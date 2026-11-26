# Código Base do Problema de Empacotamento de Cargas - PPI da Cotrifred
# NÃO ALTERE ESTE ARQUIVO!

import random
import time
import io
import contextlib
import sys
sys.stdout.reconfigure(encoding="utf-8")  # garante a impressão dos ícones dos níveis também no Windows

# Instância de teste ---------------------------------------------------------------------------

L = 24   # largura do caminhão (colunas)
A = 10   # altura do caminhão (linhas)

# Dicionário no formato identificador da caixa: (largura, altura) 
CAIXAS = {
     1: (3, 4),   2: (4, 2),   3: (2, 4),   4: (2, 5),   5: (2, 3),   6: (2, 7),
     7: (3, 5),   8: (3, 5),   9: (1, 3),  10: (2, 5),  11: (2, 5),  12: (5, 2),
    13: (3, 2),  14: (5, 3),  15: (4, 2),  16: (3, 2),  17: (5, 2),  18: (4, 2),
    19: (2, 6),  20: (2, 5),  21: (4, 4),  22: (3, 5),  23: (2, 7),
}
N = len(CAIXAS) # número de caixas

ORCAMENTO = 50000   # num máximo de avaliações (chamadas de z) por execução. Para tornar comparação justa.

# Níveis de qualidade de carregamento baseado nas células livres no caminhão: (nível, mínimo, máximo)
NIVEIS = [
    ("💎 Diamante", 0, 1),
    ("🥇 Ouro", 2, 3),
    ("🥈 Prata", 4, 5),
    ("🥉 Bronze", 6, 10),
    ("🔩 Ferro", 11, 20),
    ("🪵 Madeira", 21, L*A),
]

# Algoritmo First Fit e avaliação ---------------------------------------------------------------------------

# Verifica se uma caixa larg x alt cabe com o canto superior esquerdo na célula (x, y)
def cabe(caminhao, x, y, larg, alt):
    if x + larg > L or y + alt > A:
        return False
    for j in range(y, y + alt):
        for i in range(x, x + larg):
            if caminhao[j][i] != 0:
                return False
    return True

# Marca as células ocupadas pela caixa a partir da célula (x, y)
def preenche(caminhao, x, y, larg, alt, caixa):
    for j in range(y, y + alt):
        for i in range(x, x + larg):
            caminhao[j][i] = caixa

# Coloca a caixa na primeira célula livre em que ela cabe (linha por linha, da esquerda
# para a direita), testando a caixa na posição original e depois girada.
# Devolve True se colocou e False se a caixa ficou de fora.
def coloca(caminhao, caixa):
    larg, alt = CAIXAS[caixa]
    for y in range(A):
        for x in range(L):
            if caminhao[y][x] != 0:
                continue
            if cabe(caminhao, x, y, larg, alt):        # posição original
                preenche(caminhao, x, y, larg, alt, caixa)
                return True
            if cabe(caminhao, x, y, alt, larg):        # girada em 90 graus
                preenche(caminhao, x, y, alt, larg, caixa)
                return True
    return False

# Coloca as caixas na ordem da permutação s. Caixa que não cabe fica de fora.
# Devolve a matriz do caminhão: 0 = célula livre, i = célula ocupada pela caixa i.
def first_fit(s):
    caminhao = []
    for y in range(A):
        caminhao.append([])
        for x in range(L):
            caminhao[y].append(0)
    for caixa in s:
        coloca(caminhao, caixa)
    return caminhao

# Área ocupada no caminhão carregado pela permutação s (não conta avaliação)
def area(s):
    caminhao = first_fit(s)
    ocupadas = 0
    for y in range(A):
        for x in range(L):
            if caminhao[y][x] != 0:
                ocupadas += 1
    return ocupadas

#Declara essa exceção específica para controlar o estouro do orçamento
class OrcamentoEsgotado(Exception):
    pass

#Globais
avaliacoes = 0      # quantas vezes z foi chamada na execução atual
melhor_z = -1       # melhor área já avaliada na execução atual
melhor_s = None     # permutação que deu melhor_z

# Avalia a solução s: devolve a área ocupada no caminhão.
# Cada chamada conta 1 avaliação. A melhor solução avaliada fica guardada.
def z(s):
    global avaliacoes, melhor_z, melhor_s
    
    #Gerencia erros comuns: s deve ter N caixas e conter cada caixa de 1 a N
    if len(s) != N:
        raise ValueError(f"A solução deve conter cada caixa de 1 a {N} exatamente uma vez: {s}")
    for caixa in CAIXAS:
        if caixa not in s:
            raise ValueError(f"A solução deve conter cada caixa de 1 a {N} exatamente uma vez: {s}")
        
    #Gerencia estouro
    if avaliacoes >= ORCAMENTO:
        raise OrcamentoEsgotado()
        
    #Incrementa uso do orçamento e calcula area empacotada
    avaliacoes += 1
    valor = area(s)
    
    #armazena se melhor
    if valor > melhor_z:
        melhor_z = valor
        melhor_s = list(s)
        
    return valor

def nivel(area):
    livres = L*A - area
    for n, ini, fim in NIVEIS:
        if ini <= livres <= fim:
            return n

# Execução de métodos ---------------------------------------------------------------------------

# Nome do método com os argumentos, para as mensagens: busca_tabu(construtivo_aleatorio, 5)
def descricao(metodo, args):
    texto = metodo.__name__ + "("
    for k in range(len(args)):
        if k > 0:
            texto += ", "
        if callable(args[k]):
            texto += args[k].__name__     # função: mostra só o nome
        else:
            texto += str(args[k])
    return texto + ")"

# Executa metodo(*args) com o orçamento de avaliações e mostra uma linha de resumo.
# O próprio método cria a sua solução inicial (por exemplo, recebendo um construtivo em args).
# Devolve a melhor solução encontrada.
def executar(metodo, *args, silencioso=False):
    global avaliacoes, melhor_z, melhor_s
    avaliacoes = 0
    melhor_z = -1
    melhor_s = None
    inicio = time.time()

    # O método roda até terminar sozinho ou até z(s) avisar que o orçamento acabou
    try:
        if silencioso:
            # descarta os prints do método (usado pelo experimento)
            with contextlib.redirect_stdout(io.StringIO()):
                metodo(*args)
        else:
            metodo(*args)
        motivo = "o método terminou sozinho"
    except OrcamentoEsgotado:
        motivo = f"orçamento de {ORCAMENTO} avaliações esgotado"

    if avaliacoes == 0:
        raise RuntimeError(f"{descricao(metodo, args)} terminou sem avaliar nenhuma solução com z(s)")

    print(f"{descricao(metodo, args)}: área {melhor_z}/{L*A} ({nivel(melhor_z)}) | "
          f"{avaliacoes} avaliações | {time.time()-inicio:.1f} s | {motivo}")
    return melhor_s

# Roda metodo(*args) 30 vezes, com sementes 1 a 30.
# Os prints do log são omitidos. Mostra quantas execuções terminaram em cada nível.
# Devolve a melhor solução obtida entre todas as execuções.
def experimento(metodo, *args, execucoes=30):
    print(f"\n=== Experimento: {descricao(metodo, args)}, {execucoes} execuções de {ORCAMENTO} avaliações ===")
    melhor = None
    melhor_area = -1

    # quantas execuções terminaram em cada nível
    contagem = {}
    for nome, ini, fim in NIVEIS:
        contagem[nome] = 0

    for semente in range(1, execucoes+1):
        random.seed(semente)
        print(f"{semente:2d}) ", end="")
        s = executar(metodo, *args, silencioso=True)
        contagem[nivel(melhor_z)] += 1
        if melhor_z > melhor_area:
            melhor = s
            melhor_area = melhor_z

    print(f"--- Resultado de {descricao(metodo, args)} ---")
    for nome, ini, fim in NIVEIS:
        print(f"{nome:11s} {contagem[nome]:2d} execuções  " + "#"*contagem[nome])
    return melhor

# Métodos só de Visualização (não conta avaliação) ---------------------------------------------------------------------------

# Desenha o caminhão carregado pela permutação s
def imprime(s):
    caminhao = first_fit(s)
    ocupadas = area(s)

    # caixas que não aparecem no caminhão ficaram de fora
    fora = []
    for caixa in s:
        carregada = False
        for linha in caminhao:
            if caixa in linha:
                carregada = True
        if not carregada:
            fora.append(caixa)

    print("\nPermutação:", end="")
    for caixa in s:
        print(f" {caixa}", end="")
    print()
    print(f"Área = {ocupadas}/{L*A} | células livres: {L*A-ocupadas} | nível: {nivel(ocupadas)} | caixas fora: {fora}")
    for linha in caminhao:
        for v in linha:
            if v == 0:
                print(" .", end=" ")
            else:
                print(f"{v:2d}", end=" ")
        print()

# Construtivos e busca de aleatória para referência ---------------------------------------------------------------------------

# Cria sol com as caixas na ordem sequencial 1, 2, ..., N
def construtivo_sequencial():
    return list(CAIXAS)

# Cria sol com as caixas em ordem aleatória
def construtivo_aleatorio():
    s = list(CAIXAS) #copia
    random.shuffle(s) #embaralha
    return s

# Cria sol com as caixas da maior para a menor área
def construtivo_guloso_maior_area():
    return sorted(CAIXAS, key=lambda b: CAIXAS[b][0]*CAIXAS[b][1], reverse=True)

# Busca aleatória: faz uma busca repetindo o construtivo aleatório até o orçamento acabar
def busca_aleatoria():
    while True:
        s = construtivo_aleatorio()
        z(s)
