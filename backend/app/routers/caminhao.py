from __future__ import annotations

import contextlib
import io
import json
import random
import sys
import threading
import time
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..dependencies import current_user
from ..models import Usuario

# Importa caminhao.py e grupo.py diretamente da pasta empacotamento/ sem alterar caminhao.py
_EMPACOTAMENTO_DIR = Path(__file__).resolve().parents[3] / "empacotamento"
if str(_EMPACOTAMENTO_DIR) not in sys.path:
    sys.path.insert(0, str(_EMPACOTAMENTO_DIR))

import caminhao as cam  # noqa: E402
import grupo as grp  # noqa: E402

router = APIRouter(prefix="/caminhao", tags=["Caminhão (Busca Tabu)"])
_EXEC_LOCK = threading.Lock()
_RESUMO_PATH = _EMPACOTAMENTO_DIR / "resultados_experimentos.json"

CONSTRUTIVOS_MAP = {
    "guloso_maior_area": ("Guloso — Maior Área", cam.construtivo_guloso_maior_area),
    "maior_lado": ("Guloso — Maior Lado", grp.construtivo_maior_lado),
    "maior_perimetro": ("Guloso — Maior Perímetro", grp.construtivo_maior_perimetro),
    "maior_altura": ("Guloso — Maior Altura", grp.construtivo_maior_altura),
    "sequencial": ("Sequencial (1 a 23)", cam.construtivo_sequencial),
    "aleatorio": ("Aleatório", cam.construtivo_aleatorio),
}


class SimulacaoIn(BaseModel):
    metodo: str = Field(default="busca_tabu")
    construtivo: str = Field(default="guloso_maior_area")
    duracao_tabu: int = Field(default=7, ge=1, le=50)
    tam_amostra: int = Field(default=40, ge=10, le=250)
    max_sem_melhora: int = Field(default=55, ge=10, le=1000)
    orcamento: int = Field(default=15000, ge=100, le=50000)
    semente: int | None = Field(default=1, ge=1, le=99999)
    permutacao_manual: list[int] | None = None


def _detalhar_carregamento(permutacao: list[int]) -> dict[str, Any]:
    """Reconstrói a grade First Fit e extrai coordenadas exatas de cada caixa carregada."""
    grade = cam.first_fit(permutacao)
    ocupadas = cam.area(permutacao)
    total = cam.L * cam.A
    livres = total - ocupadas
    niv = cam.nivel(ocupadas)

    # Identifica retângulo ocupado por cada caixa na grade
    limites: dict[int, list[int]] = {}
    for y in range(cam.A):
        for x in range(cam.L):
            cid = grade[y][x]
            if cid != 0:
                if cid not in limites:
                    limites[cid] = [x, y, x, y]
                else:
                    limites[cid][0] = min(limites[cid][0], x)
                    limites[cid][1] = min(limites[cid][1], y)
                    limites[cid][2] = max(limites[cid][2], x)
                    limites[cid][3] = max(limites[cid][3], y)

    caixas_alocadas = []
    caixas_fora = []

    for ordem_idx, cid in enumerate(permutacao):
        larg_orig, alt_orig = cam.CAIXAS[cid]
        if cid in limites:
            x1, y1, x2, y2 = limites[cid]
            larg_usada = x2 - x1 + 1
            alt_usada = y2 - y1 + 1
            girada = (larg_usada != larg_orig) or (alt_usada != alt_orig)
            caixas_alocadas.append({
                "id": cid,
                "ordem": ordem_idx + 1,
                "x": x1,
                "y": y1,
                "largura": larg_usada,
                "altura": alt_usada,
                "largura_original": larg_orig,
                "altura_original": alt_orig,
                "girada": girada,
                "area": larg_orig * alt_orig,
            })
        else:
            caixas_fora.append({
                "id": cid,
                "ordem": ordem_idx + 1,
                "largura": larg_orig,
                "altura": alt_orig,
                "area": larg_orig * alt_orig,
            })

    return {
        "permutacao": list(permutacao),
        "area_ocupada": ocupadas,
        "celulas_livres": livres,
        "total_celulas": total,
        "taxa_ocupacao": round((ocupadas / total) * 100, 2),
        "nivel": niv,
        "grade": grade,
        "caixas_alocadas": caixas_alocadas,
        "caixas_fora": caixas_fora,
    }


def _extrair_historico_log(log_texto: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Lê o log gerado por busca_tabu e separa histórico + trecho didático onde ref piora."""
    linhas = []
    for raw in log_texto.splitlines():
        raw = raw.strip()
        if not raw or "ref=" not in raw or "inc=" not in raw or "|" not in raw:
            continue
        try:
            esquerda, direita = raw.split("|", 1)
            partes = esquerda.strip().split()
            it = int(partes[0])
            ref_val = int(partes[1].split("=")[1])
            inc_val = int(partes[2].split("=")[1])
            linhas.append({
                "it": it,
                "ref": ref_val,
                "inc": inc_val,
                "linha_log": raw,
                "permutacao_str": direita.strip(),
            })
        except Exception:
            continue

    # Procura uma janela de ~12 iterações seguidas em que ref piora em pelo menos um passo (requisito Slide de Log)
    trecho_piora: list[dict[str, Any]] = []
    melhor_janela_idx = None
    for idx in range(1, len(linhas)):
        if linhas[idx]["ref"] < linhas[idx - 1]["ref"]:
            melhor_janela_idx = idx
            # Prefere uma janela onde logo depois a busca volte a subir
            fim_busca = min(len(linhas), idx + 8)
            if any(linhas[k]["ref"] > linhas[idx]["ref"] for k in range(idx + 1, fim_busca)):
                break

    if melhor_janela_idx is not None:
        ini = max(0, melhor_janela_idx - 3)
        fim = min(len(linhas), ini + 12)
        trecho_piora = linhas[ini:fim]
    else:
        trecho_piora = linhas[:12]

    # Se houver muitas iterações, envia até 300 pontos para o gráfico mantendo fidelidade
    if len(linhas) > 300:
        passo = max(1, len(linhas) // 300)
        amostradas = linhas[::passo]
        if linhas[-1] != amostradas[-1]:
            amostradas.append(linhas[-1])
    else:
        amostradas = linhas

    return amostradas, trecho_piora


@router.get("/instancia")
def obter_instancia(_: Usuario = Depends(current_user)):
    caixas_lista = [
        {
            "id": cid,
            "largura": larg,
            "altura": alt,
            "area": larg * alt,
        }
        for cid, (larg, alt) in cam.CAIXAS.items()
    ]
    return {
        "largura_caminhao": cam.L,
        "altura_caminhao": cam.A,
        "total_celulas": cam.L * cam.A,
        "num_caixas": cam.N,
        "soma_areas_caixas": sum(c["area"] for c in caixas_lista),
        "orcamento_oficial": 50000,
        "caixas": caixas_lista,
        "niveis": [
            {"nome": nome, "min_livres": ini, "max_livres": fim}
            for nome, ini, fim in cam.NIVEIS
        ],
        "construtivos": [
            {"id": k, "nome": label} for k, (label, _) in CONSTRUTIVOS_MAP.items()
        ],
    }


@router.get("/experimentos-resumo")
def obter_experimentos_resumo(_: Usuario = Depends(current_user)):
    if _RESUMO_PATH.exists():
        with open(_RESUMO_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"experimentos": []}


@router.post("/simular")
def simular_carregamento(
    dados: SimulacaoIn,
    _: Usuario = Depends(current_user),
):
    if dados.construtivo not in CONSTRUTIVOS_MAP:
        raise HTTPException(400, f"Construtivo inválido: {dados.construtivo}")

    if dados.permutacao_manual is not None:
        if len(dados.permutacao_manual) != cam.N or set(dados.permutacao_manual) != set(cam.CAIXAS.keys()):
            raise HTTPException(
                400,
                f"A permutação manual deve conter cada caixa de 1 a {cam.N} exatamente uma vez.",
            )

    _, fn_construtivo_base = CONSTRUTIVOS_MAP[dados.construtivo]

    with _EXEC_LOCK:
        orcamento_original = cam.ORCAMENTO
        try:
            if dados.semente is not None:
                random.seed(dados.semente)

            if dados.permutacao_manual is not None:
                sol_inicial = list(dados.permutacao_manual)
            else:
                sol_inicial = fn_construtivo_base()

            detalhe_inicial = _detalhar_carregamento(sol_inicial)

            if dados.metodo == "apenas_construtivo":
                return {
                    "metodo": dados.metodo,
                    "construtivo": dados.construtivo,
                    "avaliacoes_usadas": 1,
                    "orcamento": dados.orcamento,
                    "tempo_segundos": 0.0,
                    "total_iteracoes": 0,
                    "motivo_parada": "Apenas solução inicial (sem busca)",
                    "solucao_inicial": detalhe_inicial,
                    "melhor_solucao": detalhe_inicial,
                    "historico_iteracoes": [],
                    "trecho_log_piora": [],
                }

            # Reaproveita exatamente a mesma sol_inicial já gerada para comparação justa Antes vs Depois
            def _construtivo_fixado():
                return list(sol_inicial)

            cam.ORCAMENTO = dados.orcamento
            cam.avaliacoes = 0
            cam.melhor_z = -1
            cam.melhor_s = None

            buf = io.StringIO()
            inicio = time.time()
            motivo = "Ótimo global atingido (240/240 células)"

            try:
                with contextlib.redirect_stdout(buf):
                    if dados.metodo == "busca_aleatoria":
                        cam.busca_aleatoria()
                    elif dados.metodo == "busca_tabu_basica":
                        grp.busca_tabu_basica(_construtivo_fixado, dados.duracao_tabu)
                    elif dados.metodo == "busca_tabu":
                        grp.busca_tabu(
                            _construtivo_fixado,
                            dados.duracao_tabu,
                            dados.tam_amostra,
                            dados.max_sem_melhora,
                        )
                    else:
                        raise HTTPException(400, f"Método inválido: {dados.metodo}")
            except cam.OrcamentoEsgotado:
                motivo = f"Orçamento de {dados.orcamento:,} avaliações atingido".replace(",", ".")

            tempo_gasto = round(time.time() - inicio, 3)
            melhor_perm = cam.melhor_s if cam.melhor_s is not None else sol_inicial
            detalhe_melhor = _detalhar_carregamento(melhor_perm)

            log_capturado = buf.getvalue()
            historico, trecho_piora = _extrair_historico_log(log_capturado)
            total_it = historico[-1]["it"] if historico else 0

            return {
                "metodo": dados.metodo,
                "construtivo": dados.construtivo,
                "avaliacoes_usadas": cam.avaliacoes,
                "orcamento": dados.orcamento,
                "tempo_segundos": tempo_gasto,
                "total_iteracoes": total_it,
                "motivo_parada": motivo,
                "solucao_inicial": detalhe_inicial,
                "melhor_solucao": detalhe_melhor,
                "historico_iteracoes": historico,
                "trecho_log_piora": trecho_piora,
            }
        finally:
            cam.ORCAMENTO = orcamento_original
