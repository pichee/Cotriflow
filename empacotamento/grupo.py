# Problema de Empacotamento de Cargas - PPI da Cotrifred
# Disciplina: Otimização Combinatória / PPI
# Arquivo do grupo (mantém compatibilidade total com caminhao.py original)

from caminhao import *


# ==============================================================================
# 1. Novos Construtivos Gulosos — Requisito 4(e)
# ==============================================================================

def construtivo_maior_lado():
    """Ordena as caixas pelo maior lado (max(largura, altura)) decrescente, desempatando pela área."""
    return sorted(
        CAIXAS,
        key=lambda c: (max(CAIXAS[c][0], CAIXAS[c][1]), CAIXAS[c][0] * CAIXAS[c][1]),
        reverse=True,
    )


def construtivo_maior_perimetro():
    """Ordena as caixas pelo maior perímetro 2*(largura + altura) decrescente, desempatando pela área."""
    return sorted(
        CAIXAS,
        key=lambda c: (2 * (CAIXAS[c][0] + CAIXAS[c][1]), CAIXAS[c][0] * CAIXAS[c][1]),
        reverse=True,
    )


def construtivo_maior_altura():
    """Ordena as caixas pela altura original decrescente, desempatando pela largura."""
    return sorted(
        CAIXAS,
        key=lambda c: (CAIXAS[c][1], CAIXAS[c][0]),
        reverse=True,
    )


# ==============================================================================
# 2. Funções Auxiliares de Vizinhança — Requisitos 4(a) e 4(b)
# ==============================================================================

def gerar_vizinhos_troca_completa(s):
    """
    Vizinhança clássica completa de troca (swap) entre pares de posições (i, j).
    Retorna lista de tuplas (vizinho, atributo_tabu).
    """
    vizinhos = []
    n = len(s)
    for i in range(n - 1):
        for j in range(i + 1, n):
            # Evita trocar duas caixas de dimensões exatamente iguais
            if CAIXAS[s[i]] == CAIXAS[s[j]]:
                continue
            viz = list(s)
            viz[i], viz[j] = viz[j], viz[i]
            par = (s[i], s[j]) if s[i] < s[j] else (s[j], s[i])
            vizinhos.append((viz, par))
    return vizinhos


def gerar_vizinhos_amostrados(s, tam_amostra=45):
    """
    Requisito 4(a) e 4(b): Amostragem aleatória combinando três tipos de movimentos:
      - Troca (swap) entre duas posições;
      - Inserção (shift/insert): retira uma caixa da posição i e insere na posição j;
      - Inversão de trecho (2-opt): inverte a sublista entre i e j.
    Permite realizar muito mais iterações dentro do orçamento de 50.000 avaliações.
    """
    vizinhos = []
    vistos = set()
    n = len(s)
    tentativas = 0
    max_tentativas = tam_amostra * 4

    while len(vizinhos) < tam_amostra and tentativas < max_tentativas:
        tentativas += 1
        i = random.randrange(n)
        j = random.randrange(n)
        if i == j:
            continue

        r = random.random()
        if r < 0.50:
            # Movimento 1: Troca (Swap)
            if CAIXAS[s[i]] == CAIXAS[s[j]]:
                continue
            a, b = (i, j) if i < j else (j, i)
            chave_mov = ("swap", a, b)
            if chave_mov in vistos:
                continue
            vistos.add(chave_mov)

            viz = list(s)
            viz[a], viz[b] = viz[b], viz[a]
            atributo = ("swap", min(s[a], s[b]), max(s[a], s[b]))
            vizinhos.append((viz, atributo))
        elif r < 0.85:
            # Movimento 2: Inserção (retira caixa da posição i e insere em j)
            chave_mov = ("ins", i, j)
            if chave_mov in vistos:
                continue
            vistos.add(chave_mov)

            viz = list(s)
            caixa = viz.pop(i)
            viz.insert(j, caixa)
            atributo = ("ins", caixa, j // 3)
            vizinhos.append((viz, atributo))
        else:
            # Movimento 3: Inversão de trecho da permutação
            a, b = (i, j) if i < j else (j, i)
            if b - a < 2 or b - a > 8:
                continue
            chave_mov = ("rev", a, b)
            if chave_mov in vistos:
                continue
            vistos.add(chave_mov)

            viz = list(s)
            viz[a : b + 1] = reversed(viz[a : b + 1])
            atributo = ("rev", s[a], s[b])
            vizinhos.append((viz, atributo))

    return vizinhos


# ==============================================================================
# 3. Implementação da Busca Tabu — Requisitos 2, 3 e 4(a..g)
# ==============================================================================

def busca_tabu_basica(construtivo=construtivo_aleatorio, duracao_tabu=7):
    """
    Versão Básica da Busca Tabu (para comparação nos slides do seminário):
    - Vizinhança completa de troca (swap)
    - Duração tabu fixa
    - Critério de aspiração e desempate por sorteio
    """
    s = construtivo()
    z_ref = z(s)
    inc = list(s)
    z_inc = z_ref
    it = 0

    lista_tabu = {}  # atributo -> iteração até a qual permanece tabu
    print(f"{it} ref={z_ref} inc={z_inc} | {' '.join(map(str, s))}")

    while z_inc < L * A:
        it += 1
        vizinhos = gerar_vizinhos_troca_completa(s)

        melhor_z_iter = -1
        candidatos_empatados = []

        for viz, atributo in vizinhos:
            z_viz = z(viz)
            eh_tabu = lista_tabu.get(atributo, 0) > it

            # Requisito 4(d): Critério de aspiração (aceita tabu se bater o recorde global z_inc)
            if eh_tabu and z_viz <= z_inc:
                continue

            if z_viz > melhor_z_iter:
                melhor_z_iter = z_viz
                candidatos_empatados = [(viz, atributo)]
            elif z_viz == melhor_z_iter:
                candidatos_empatados.append((viz, atributo))

        if not candidatos_empatados:
            break

        # Requisito 4(g): Desempate por sorteio em platôs
        s, atributo_escolhido = random.choice(candidatos_empatados)
        z_ref = melhor_z_iter
        lista_tabu[atributo_escolhido] = it + duracao_tabu

        if z_ref > z_inc:
            inc = list(s)
            z_inc = z_ref

        print(f"{it} ref={z_ref} inc={z_inc} | {' '.join(map(str, s))}")


def busca_tabu(
    construtivo=construtivo_guloso_maior_area,
    duracao_tabu=7,
    tam_amostra=40,
    max_sem_melhora=55,
):
    """
    Busca Tabu Calibrada (Principal) — integra os diferenciais do Requisito 4:
      (a) Movimentos mistos: troca (swap) + inserção (insert) + inversão de trecho
      (b) Vizinhança amostrada (tam_amostra vizinhos por iteração)
      (c) Duração tabu dinâmica sorteada no intervalo [duracao_tabu - 2, duracao_tabu + 3]
      (d) Critério de aspiração global (aceita tabu se z_viz > z_inc)
      (e) Compatível com qualquer construtivo inicial
      (f) Diversificação: recomeça de nova solução quando fica max_sem_melhora iterações estagnada
      (g) Desempate aleatório entre vizinhos de mesmo valor em platôs
    """
    s = construtivo()       # solução de referência inicial
    z_ref = z(s)
    inc = list(s)           # incumbente (melhor solução encontrada até o momento)
    z_inc = z_ref
    melhor_ciclo = z_ref    # melhor valor atingido no ciclo atual antes de diversificar
    it = 0                  # contador de iterações
    sem_melhora = 0         # contador de estagnação no ciclo atual
    ciclos = 0              # contador de recomeços (diversificações)
    lista_tabu = {}         # dicionário: atributo -> iteração em que deixa de ser tabu

    print(f"{it} ref={z_ref} inc={z_inc} | {' '.join(map(str, s))}")

    # Se já atingiu ocupação máxima do caminhão (240/240), encerra
    while z_inc < L * A:
        it += 1
        vizinhos = gerar_vizinhos_amostrados(s, tam_amostra)

        melhor_z_iter = -1
        candidatos_empatados = []

        for viz, atributo in vizinhos:
            z_viz = z(viz)
            eh_tabu = lista_tabu.get(atributo, 0) > it

            # (d) Critério de aspiração: permite movimento tabu se superar a incumbente
            if eh_tabu and z_viz <= z_inc:
                continue

            if z_viz > melhor_z_iter:
                melhor_z_iter = z_viz
                candidatos_empatados = [(viz, atributo)]
            elif z_viz == melhor_z_iter:
                candidatos_empatados.append((viz, atributo))

        # Caso raríssimo em que todos os vizinhos amostrados sejam tabu sem aspiração
        if not candidatos_empatados:
            viz, atributo = random.choice(vizinhos)
            candidatos_empatados = [(viz, atributo)]
            melhor_z_iter = z(viz)

        # (g) Sorteio entre os melhores vizinhos empatados (navegação em platôs)
        s, atributo_escolhido = random.choice(candidatos_empatados)
        z_ref = melhor_z_iter

        # (c) Duração tabu dinâmica num intervalo
        tenure = random.randint(max(2, duracao_tabu - 2), duracao_tabu + 3)
        lista_tabu[atributo_escolhido] = it + tenure

        if z_ref > z_inc:
            inc = list(s)
            z_inc = z_ref

        if z_ref > melhor_ciclo:
            melhor_ciclo = z_ref
            sem_melhora = 0
        else:
            sem_melhora += 1

        # Log obrigatório de cada iteração (Requisito 2)
        print(f"{it} ref={z_ref} inc={z_inc} | {' '.join(map(str, s))}")

        # (f) Diversificação: recomeça a busca de outra região se estagnar por muitas iterações
        if sem_melhora >= max_sem_melhora and z_inc < L * A:
            ciclos += 1
            if ciclos % 2 == 1:
                # Recomeça de uma permutação totalmente nova para explorar outra bacia
                s = construtivo_aleatorio()
            else:
                # Perturba fortemente os blocos iniciais da incumbente
                s = list(inc)
                trecho = s[:12]
                random.shuffle(trecho)
                s[:12] = trecho
            z_ref = z(s)
            if z_ref > z_inc:
                inc = list(s)
                z_inc = z_ref
            melhor_ciclo = z_ref
            lista_tabu.clear()
            sem_melhora = 0


# ==============================================================================
# 4. Execução Oficial (apenas quando grupo.py é rodado diretamente)
# ==============================================================================

if __name__ == "__main__":
    print("=== 1. Construtivos Iniciais ===")
    imprime(construtivo_sequencial())
    imprime(construtivo_guloso_maior_area())
    imprime(construtivo_maior_lado())
    imprime(construtivo_maior_perimetro())

    print("\n=== 2. Exemplo de Log de Execução (para o Slide de Log) ===")
    random.seed(1)
    executar(busca_tabu, construtivo_guloso_maior_area, 8)

    print("\n=== 3. Comparação de Experimentos (30 execuções cada) ===")
    experimento(busca_aleatoria)
    experimento(busca_tabu_basica, construtivo_aleatorio, 7)
    melhor = experimento(busca_tabu, construtivo_guloso_maior_area, 8)

    print("\n=== 4. Melhor Solução Encontrada ===")
    imprime(melhor)
