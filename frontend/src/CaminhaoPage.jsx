import React, { useEffect, useId, useMemo, useState } from 'react'
import {
  Award, Boxes, Check, Copy, Pause, Play, RefreshCw, RotateCw,
  SkipBack, SkipForward, Sparkles, Terminal, TrendingUp, Truck
} from 'lucide-react'
import api from './api'

// Paleta de 23 cores bem distintas com bom contraste para identificar cada caixa (1 a 23)
const BOX_COLORS = [
  '#2f7d46', '#2b6cb0', '#c05621', '#6b46c1', '#b83280', '#2c7a7b',
  '#975a16', '#2f855a', '#c53030', '#3182ce', '#805ad5', '#d69e2e',
  '#38b2ac', '#dd6b20', '#5a67d8', '#9b2c2c', '#285e61', '#744210',
  '#4c51bf', '#276749', '#ad3978', '#2a4365', '#7b341e'
]

function corCaixa(id) {
  return BOX_COLORS[(Number(id) - 1) % BOX_COLORS.length]
}

function classeNivel(nivelTexto = '') {
  if (nivelTexto.includes('Diamante')) return 'tier-diamante'
  if (nivelTexto.includes('Ouro')) return 'tier-ouro'
  if (nivelTexto.includes('Prata')) return 'tier-prata'
  if (nivelTexto.includes('Bronze')) return 'tier-bronze'
  if (nivelTexto.includes('Ferro')) return 'tier-ferro'
  return 'tier-madeira'
}

export default function CaminhaoPage() {
  const uid = useId()
  const [instancia, setInstancia] = useState(null)
  const [resumoExp, setResumoExp] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [loading, setLoading] = useState(true)
  const [simulando, setSimulando] = useState(false)
  const [erro, setErro] = useState('')

  // Parâmetros de simulação
  const [metodo, setMetodo] = useState('busca_tabu')
  const [construtivo, setConstrutivo] = useState('guloso_maior_area')
  const [duracaoTabu, setDuracaoTabu] = useState(7)
  const [tamAmostra, setTamAmostra] = useState(40)
  const [orcamento, setOrcamento] = useState(15000)
  const [semente, setSemente] = useState(1)

  // Visualização e abas
  const [abaAtiva, setAbaAtiva] = useState('carroceria')
  const [modoVisao, setModoVisao] = useState('melhor') // 'melhor' | 'inicial'
  const [passoFirstFit, setPassoFirstFit] = useState(23)
  const [animando, setAnimando] = useState(false)
  const [caixaDestaque, setCaixaDestaque] = useState(null)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    let ativo = true
    async function init() {
      setLoading(true)
      try {
        const [instRes, expRes, simRes] = await Promise.all([
          api.get('/caminhao/instancia'),
          api.get('/caminhao/experimentos-resumo'),
          api.post('/caminhao/simular', {
            metodo: 'busca_tabu',
            construtivo: 'guloso_maior_area',
            duracao_tabu: 7,
            tam_amostra: 40,
            max_sem_melhora: 55,
            orcamento: 15000,
            semente: 1
          })
        ])
        if (!ativo) return
        setInstancia(instRes.data)
        setResumoExp(expRes.data)
        setResultado(simRes.data)
        setPassoFirstFit(instRes.data?.num_caixas || 23)
      } catch (e) {
        if (ativo) setErro(e.response?.data?.detail || 'Erro ao carregar módulo do caminhão.')
      } finally {
        if (ativo) setLoading(false)
      }
    }
    init()
    return () => { ativo = false }
  }, [])

  async function executarSimulacao(e, overridePayload = null) {
    if (e) e.preventDefault()
    setSimulando(true)
    setErro('')
    setAnimando(false)
    try {
      const payload = overridePayload || {
        metodo,
        construtivo,
        duracao_tabu: Number(duracaoTabu),
        tam_amostra: Number(tamAmostra),
        max_sem_melhora: 55,
        orcamento: Number(orcamento),
        semente: semente === '' ? null : Number(semente)
      }
      const { data } = await api.post('/caminhao/simular', payload)
      setResultado(data)
      setModoVisao('melhor')
      setPassoFirstFit(instancia?.num_caixas || 23)
    } catch (err) {
      setErro(err.response?.data?.detail || 'Falha ao executar simulação.')
    } finally {
      setSimulando(false)
    }
  }

  async function carregarMelhorDosExperimentos(permutacao) {
    if (!Array.isArray(permutacao) || permutacao.length === 0) return
    await executarSimulacao(null, {
      metodo: 'apenas_construtivo',
      construtivo: 'guloso_maior_area',
      duracao_tabu: Number(duracaoTabu),
      tam_amostra: Number(tamAmostra),
      max_sem_melhora: 55,
      orcamento: 100,
      semente: 1,
      permutacao_manual: permutacao
    })
    setAbaAtiva('carroceria')
  }

  const totalCaixas = instancia?.num_caixas || 23
  const dadosVisao = useMemo(() => {
    if (!resultado) return null
    return modoVisao === 'inicial' ? resultado.solucao_inicial : resultado.melhor_solucao
  }, [resultado, modoVisao])

  // Animação passo a passo do algoritmo First Fit
  useEffect(() => {
    if (!animando) return
    const timer = setInterval(() => {
      setPassoFirstFit(atual => {
        if (atual >= totalCaixas) {
          setAnimando(false)
          return totalCaixas
        }
        return atual + 1
      })
    }, 420)
    return () => clearInterval(timer)
  }, [animando, totalCaixas])

  // Caixas visíveis até o passo atual do First Fit
  const estadoPasso = useMemo(() => {
    if (!dadosVisao) return { alocadas: [], fora: [], areaAtual: 0, caixaAtualId: null }
    const alocadas = dadosVisao.caixas_alocadas.filter(c => c.ordem <= passoFirstFit)
    const fora = dadosVisao.caixas_fora.filter(c => c.ordem <= passoFirstFit)
    const areaAtual = alocadas.reduce((acc, c) => acc + c.area, 0)
    const caixaAtualId = passoFirstFit >= 1 && passoFirstFit <= dadosVisao.permutacao.length
      ? dadosVisao.permutacao[passoFirstFit - 1]
      : null
    return { alocadas, fora, areaAtual, caixaAtualId }
  }, [dadosVisao, passoFirstFit])

  function iniciarAnimacao() {
    if (passoFirstFit >= totalCaixas) setPassoFirstFit(1)
    setAnimando(true)
  }

  function copiarLog() {
    if (!resultado?.trecho_log_piora?.length) return
    const texto = resultado.trecho_log_piora.map(l => l.linha_log).join('\n')
    navigator.clipboard.writeText(texto).then(() => {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    }).catch(() => {})
  }

  const progressoSlider = `${Math.round(((passoFirstFit - 1) / Math.max(1, totalCaixas - 1)) * 100)}%`

  if (loading) {
    return <div className="panel empty">Carregando simulador de empacotamento do caminhão...</div>
  }

  const largCam = instancia?.largura_caminhao || 24
  const altCam = instancia?.altura_caminhao || 10
  const totalCelulas = instancia?.total_celulas || 240
  const melhor = resultado?.melhor_solucao
  const inicial = resultado?.solucao_inicial
  const ganhoArea = melhor && inicial ? melhor.area_ocupada - inicial.area_ocupada : 0

  return (
    <div className="truck-page">
      <div className="page-head">
        <div>
          <span className="eyebrow">OTIMIZAÇÃO COMBINATÓRIA • BUSCA TABU</span>
          <h1>Carregamento do Caminhão</h1>
          <p>
            Empacotamento 2D via algoritmo <b>First Fit</b> + meta-heurística <b>Busca Tabu</b> ({largCam}×{altCam} = {totalCelulas} células, {totalCaixas} caixas somando {instancia?.soma_areas_caixas || 241} células).
          </p>
        </div>
      </div>

      {erro && <div className="error" style={{ marginBottom: 18 }}>{erro}</div>}

      {/* Painel de Configuração da Busca Tabu */}
      <form className="panel truck-controls" onSubmit={executarSimulacao}>
        <div className="truck-controls-grid">
          <label>
            Método de Otimização
            <select value={metodo} onChange={e => setMetodo(e.target.value)}>
              <option value="busca_tabu">Busca Tabu Calibrada (Completa)</option>
              <option value="busca_tabu_basica">Busca Tabu Básica (Troca Completa)</option>
              <option value="busca_aleatoria">Busca Aleatória (Referência)</option>
              <option value="apenas_construtivo">Apenas Construtivo (Sem Busca)</option>
            </select>
          </label>

          <label>
            Solução Inicial (Construtivo)
            <select value={construtivo} onChange={e => setConstrutivo(e.target.value)} disabled={metodo === 'busca_aleatoria'}>
              {(instancia?.construtivos || []).map(c => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </label>

          <label>
            Duração Tabu (Tenure)
            <input
              type="number"
              min="1"
              max="40"
              value={duracaoTabu}
              onChange={e => setDuracaoTabu(e.target.value)}
              disabled={!metodo.startsWith('busca_tabu')}
            />
          </label>

          <label>
            Vizinhos / Iteração
            <input
              type="number"
              min="10"
              max="250"
              value={tamAmostra}
              onChange={e => setTamAmostra(e.target.value)}
              disabled={metodo !== 'busca_tabu'}
            />
          </label>

          <label>
            Orçamento z(s)
            <select value={orcamento} onChange={e => setOrcamento(Number(e.target.value))}>
              <option value={5000}>5.000 avaliações (Rápido ~0.6s)</option>
              <option value={15000}>15.000 avaliações (Padrão ~1.7s)</option>
              <option value={50000}>50.000 avaliações (Oficial PPI)</option>
            </select>
          </label>

          <label>
            Semente (1–30)
            <input
              type="number"
              min="1"
              max="9999"
              value={semente}
              onChange={e => setSemente(e.target.value)}
            />
          </label>
        </div>

        <div className="truck-controls-footer">
          <span className="muted">
            {resultado ? `${resultado.motivo_parada} em ${resultado.tempo_segundos}s` : 'Configure os parâmetros e execute a Busca Tabu.'}
          </span>
          <button type="submit" className="primary" disabled={simulando}>
            <RefreshCw size={17} className={simulando ? 'spin' : ''} />
            {simulando ? 'Executando Busca Tabu...' : 'Rodar Busca Tabu'}
          </button>
        </div>
      </form>

      {/* Cards de Indicadores da Execução */}
      {melhor && (
        <div className="stats truck-kpis">
          <div className="stat">
            <div className="stat-icon"><Truck size={22} /></div>
            <div>
              <span>Área Ocupada (z)</span>
              <strong>{melhor.area_ocupada}/{totalCelulas} <small>({melhor.taxa_ocupacao}%)</small></strong>
              {ganhoArea > 0 && <em className="kpi-gain">+{ganhoArea} células vs. inicial ({inicial.area_ocupada})</em>}
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon"><Award size={22} /></div>
            <div>
              <span>Nível de Qualidade</span>
              <strong>
                <span className={`tier-badge ${classeNivel(melhor.nivel)}`}>{melhor.nivel}</span>
              </strong>
              <em className="kpi-sub">{melhor.celulas_livres} {melhor.celulas_livres === 1 ? 'célula livre' : 'células livres'}</em>
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon"><Boxes size={22} /></div>
            <div>
              <span>Caixas Carregadas</span>
              <strong>{melhor.caixas_alocadas.length} de {totalCaixas}</strong>
              <em className="kpi-sub">
                {melhor.caixas_fora.length === 0
                  ? 'Nenhuma caixa ficou de fora'
                  : `Fora: [${melhor.caixas_fora.map(c => c.id).join(', ')}]`}
              </em>
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon"><Sparkles size={22} /></div>
            <div>
              <span>Esforço da Busca</span>
              <strong>{resultado.avaliacoes_usadas.toLocaleString('pt-BR')} <small>aval.</small></strong>
              <em className="kpi-sub">{resultado.total_iteracoes} iterações • {resultado.tempo_segundos}s</em>
            </div>
          </div>
        </div>
      )}

      {/* Abas de Visualização (Carroceria 2D | Evolução & Log | Experimentos 30x) */}
      <div className="truck-tabs-shell">
        <div className="truck-tablist" role="tablist" aria-label="Visualizações do empacotamento">
          <button
            type="button"
            role="tab"
            id={`${uid}-tab-carroceria`}
            aria-selected={abaAtiva === 'carroceria'}
            onClick={() => setAbaAtiva('carroceria')}
          >
            <Truck size={17} />
            <span>Carroceria 2D & First Fit</span>
          </button>
          <button
            type="button"
            role="tab"
            id={`${uid}-tab-log`}
            aria-selected={abaAtiva === 'log'}
            onClick={() => setAbaAtiva('log')}
          >
            <TrendingUp size={17} />
            <span>Evolução (ref vs inc) & Log</span>
          </button>
          <button
            type="button"
            role="tab"
            id={`${uid}-tab-exp`}
            aria-selected={abaAtiva === 'exp'}
            onClick={() => setAbaAtiva('exp')}
          >
            <Award size={17} />
            <span>Experimento Oficial (30 Execuções)</span>
          </button>
        </div>

        {/* ABA 1: CARROCERIA 2D */}
        <div
          role="tabpanel"
          aria-labelledby={`${uid}-tab-carroceria`}
          hidden={abaAtiva !== 'carroceria'}
        >
          {dadosVisao && (
            <div className="panel truck-panel-body">
              <div className="truck-vis-toolbar">
                <div className="toggle-group" role="group" aria-label="Comparar antes e depois">
                  <button
                    type="button"
                    className={modoVisao === 'melhor' ? 'active' : ''}
                    onClick={() => { setModoVisao('melhor'); setPassoFirstFit(totalCaixas); setAnimando(false) }}
                  >
                    Depois: Melhor Solução ({melhor?.area_ocupada}/{totalCelulas} • {melhor?.nivel})
                  </button>
                  <button
                    type="button"
                    className={modoVisao === 'inicial' ? 'active' : ''}
                    onClick={() => { setModoVisao('inicial'); setPassoFirstFit(totalCaixas); setAnimando(false) }}
                  >
                    Antes: Solução Inicial ({inicial?.area_ocupada}/{totalCelulas} • {inicial?.nivel})
                  </button>
                </div>

                {/* Controle Passo a Passo do First Fit */}
                <div className="firstfit-stepper">
                  <button
                    type="button"
                    className="secondary btn-sm"
                    onClick={() => { setAnimando(false); setPassoFirstFit(p => Math.max(0, p - 1)) }}
                    disabled={passoFirstFit <= 0}
                    title="Caixa anterior"
                  >
                    <SkipBack size={15} />
                  </button>
                  <button
                    type="button"
                    className="primary btn-sm"
                    onClick={() => animando ? setAnimando(false) : iniciarAnimacao()}
                  >
                    {animando ? <Pause size={15} /> : <Play size={15} />}
                    {animando ? 'Pausar' : 'Animar First Fit'}
                  </button>
                  <button
                    type="button"
                    className="secondary btn-sm"
                    onClick={() => { setAnimando(false); setPassoFirstFit(p => Math.min(totalCaixas, p + 1)) }}
                    disabled={passoFirstFit >= totalCaixas}
                    title="Próxima caixa"
                  >
                    <SkipForward size={15} />
                  </button>

                  <label className="stepper-slider-label" htmlFor={`${uid}-ff-range`}>
                    <span>Passo: <b>{passoFirstFit}/{totalCaixas}</b> ({estadoPasso.areaAtual}/{totalCelulas} cél.)</span>
                    <input
                      id={`${uid}-ff-range`}
                      type="range"
                      min="0"
                      max={totalCaixas}
                      value={passoFirstFit}
                      style={{ '--progress': progressoSlider }}
                      onChange={e => { setAnimando(false); setPassoFirstFit(Number(e.target.value)) }}
                    />
                  </label>
                </div>
              </div>

              {/* Desenho do Caminhão 24x10 */}
              <div className="truck-illustration-wrap">
                <div className="truck-chassis">
                  <div className="truck-cargo-box">
                    <div className="truck-ruler-top">
                      {Array.from({ length: largCam }, (_, i) => <span key={i}>{i + 1}</span>)}
                    </div>
                    <div className="truck-cargo-row">
                      <div className="truck-ruler-left">
                        {Array.from({ length: altCam }, (_, j) => <span key={j}>{j + 1}</span>)}
                      </div>

                      <div
                        className="truck-grid-2d"
                        style={{
                          '--cols': largCam,
                          '--rows': altCam
                        }}
                      >
                        {/* Células vazias de fundo */}
                        {Array.from({ length: largCam * altCam }, (_, idx) => (
                          <div key={`cell-${idx}`} className="truck-empty-cell" />
                        ))}

                        {/* Caixas posicionadas pelo First Fit */}
                        {estadoPasso.alocadas.map(caixa => {
                          const isDestaque = caixaDestaque === caixa.id || (animando && estadoPasso.caixaAtualId === caixa.id)
                          return (
                            <div
                              key={`box-${caixa.id}`}
                              className={`truck-box-item ${isDestaque ? 'highlight' : ''}`}
                              style={{
                                gridColumn: `${caixa.x + 1} / span ${caixa.largura}`,
                                gridRow: `${caixa.y + 1} / span ${caixa.altura}`,
                                '--box-bg': corCaixa(caixa.id)
                              }}
                              onMouseEnter={() => setCaixaDestaque(caixa.id)}
                              onMouseLeave={() => setCaixaDestaque(null)}
                              title={`Caixa #${caixa.id} (${caixa.ordem}ª da fila) • Alocada em (${caixa.x + 1}, ${caixa.y + 1}) • Dimensão usada: ${caixa.largura}×${caixa.altura}${caixa.girada ? ` (girada 90° de ${caixa.largura_original}×${caixa.altura_original})` : ''} • Área: ${caixa.area}`}
                            >
                              <strong className="box-id">{caixa.id}</strong>
                              <span className="box-dim">
                                {caixa.largura}×{caixa.altura}
                                {caixa.girada && <RotateCw size={10} className="rot-icon" />}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Cabine estilizada do caminhão igual à ilustração do PDF */}
                  <div className="truck-cabin" aria-hidden="true">
                    <div className="truck-window" />
                    <div className="truck-bumper" />
                  </div>
                </div>

                <div className="truck-wheels" aria-hidden="true">
                  <div className="wheel w1" />
                  <div className="wheel w2" />
                  <div className="wheel w3" />
                </div>
              </div>

              {/* Permutação s = [...] + Caixas que sobraram fora */}
              <div className="truck-details-split">
                <div className="perm-card">
                  <h4>Permutação de Carregamento <code>s</code> (ordem enviada ao First Fit)</h4>
                  <p className="muted small-note">
                    Passe o mouse em qualquer caixa para destacá-la na carroceria. Ícone <RotateCw size={12} style={{ verticalAlign: 'middle' }} /> indica caixa girada em 90°.
                  </p>
                  <div className="perm-chips">
                    {dadosVisao.permutacao.map((cid, idx) => {
                      const entrou = dadosVisao.caixas_alocadas.some(b => b.id === cid)
                      const visivelNoPasso = idx + 1 <= passoFirstFit
                      return (
                        <button
                          type="button"
                          key={`perm-${cid}`}
                          className={`perm-chip ${entrou ? 'in' : 'out'} ${!visivelNoPasso ? 'pending' : ''} ${caixaDestaque === cid ? 'active' : ''}`}
                          style={{ '--chip-color': corCaixa(cid) }}
                          onMouseEnter={() => setCaixaDestaque(cid)}
                          onMouseLeave={() => setCaixaDestaque(null)}
                          onClick={() => { setAnimando(false); setPassoFirstFit(idx + 1) }}
                        >
                          <span className="perm-ord">{idx + 1}º</span>
                          <b>#{cid}</b>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="leftover-card">
                  <h4>Fora do Caminhão (Próxima Viagem)</h4>
                  {estadoPasso.fora.length === 0 ? (
                    <div className="leftover-empty">
                      Todas as caixas avaliadas até o passo {passoFirstFit} couberam na carroceria!
                    </div>
                  ) : (
                    <div className="leftover-list">
                      {estadoPasso.fora.map(c => (
                        <div
                          key={`out-${c.id}`}
                          className="leftover-box"
                          style={{ '--box-bg': corCaixa(c.id) }}
                        >
                          <strong>Caixa #{c.id}</strong>
                          <span>{c.largura}×{c.altura} ({c.area} cél.)</span>
                          <small>{c.ordem}ª na ordem</small>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ABA 2: GRÁFICO DE EVOLUÇÃO E LOG DE ITERAÇÕES */}
        <div
          role="tabpanel"
          aria-labelledby={`${uid}-tab-log`}
          hidden={abaAtiva !== 'log'}
        >
          <div className="panel truck-panel-body">
            {!resultado?.historico_iteracoes?.length ? (
              <div className="empty">
                Selecione <b>Busca Tabu Calibrada</b> ou <b>Busca Tabu Básica</b> e clique em "Rodar Busca Tabu" para visualizar a curva de evolução e o log de iterações.
              </div>
            ) : (
              <>
                <div className="panel-title">
                  <div>
                    <h3>Curva de Evolução da Busca Tabu (<code>ref</code> vs <code>inc</code>)</h3>
                    <p>
                      Note como a solução de referência (<code>ref</code>) aceita pioras temporárias para escapar de ótimos locais enquanto a incumbente (<code>inc</code>) preserva o recorde.
                    </p>
                  </div>
                </div>

                <EvolucaoChart historico={resultado.historico_iteracoes} maxArea={totalCelulas} />

                <div>
                  <div className="log-header-row">
                    <div>
                      <h4><Terminal size={15} style={{ verticalAlign: 'middle' }} /> Histórico Completo de Iterações</h4>
                      <p className="muted small-note">
                        Formato: <code>it ref=Z_ref inc=Z_inc | permutação</code>
                      </p>
                    </div>
                  </div>
                  <div className="log-terminal scrollable-log">
                    {resultado.historico_iteracoes.map(item => (
                      <div key={`full-${item.it}`} className="log-line">
                        <code>{item.linha_log}</code>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ABA 3: EXPERIMENTO OFICIAL 30 EXECUÇÕES */}
        <div
          role="tabpanel"
          aria-labelledby={`${uid}-tab-exp`}
          hidden={abaAtiva !== 'exp'}
        >
          <div className="panel truck-panel-body">
            <div className="panel-title">
              <div>
                <h3>Comparativo Reprodutível — 30 Execuções (<code>sementes 1 a 30</code>, 50.000 avaliações)</h3>
                <p>
                  Resultados gerados exatamente pela função <code>experimento()</code> de <code>caminhao.py</code> para o Slide de Resultados.
                </p>
              </div>
              {resumoExp?.melhor_permutacao_geral && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => carregarMelhorDosExperimentos(resumoExp.melhor_permutacao_geral)}
                >
                  <Truck size={16} />
                  Desenhar Melhor Solução ({resumoExp.melhor_area_geral}/240)
                </button>
              )}
            </div>

            {/* Régua de Níveis do PDF */}
            <div className="levels-legend">
              {(instancia?.niveis || []).map(nv => (
                <div key={nv.nome} className={`level-pill ${classeNivel(nv.nome)}`}>
                  <b>{nv.nome}</b>
                  <span>
                    {nv.max_livres >= 200
                      ? `${nv.min_livres}+ células livres`
                      : `${nv.min_livres} a ${nv.max_livres} livres`}
                  </span>
                </div>
              ))}
            </div>

            {!resumoExp?.experimentos?.length ? (
              <div className="empty">Gerando tabelas das 30 execuções oficiais... recarregue em instantes.</div>
            ) : (
              <div className="exp-cards-grid">
                {resumoExp.experimentos.map(exp => (
                  <div key={exp.id} className="exp-card">
                    <div className="exp-card-head">
                      <div>
                        <h4>{exp.titulo}</h4>
                        <code>{exp.chamada}</code>
                      </div>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => carregarMelhorDosExperimentos(exp.melhor_permutacao)}
                      >
                        Ver na Carroceria →
                      </button>
                    </div>

                    <div className="exp-metrics-bar">
                      <span>Melhor: <b>{exp.melhor_area}/240</b></span>
                      <span>Média: <b>{exp.media_area}/240</b></span>
                      <span>Mínima: <b>{exp.min_area}/240</b></span>
                    </div>

                    <div className="exp-bars">
                      {exp.niveis.map(n => {
                        const pct = Math.round((n.execucoes / exp.execucoes) * 100)
                        return (
                          <div key={n.nome} className="exp-bar-row">
                            <span className="exp-bar-label">{n.nome}</span>
                            <div className="exp-bar-track">
                              <div
                                className={`exp-bar-fill ${classeNivel(n.nome)}`}
                                style={{ inlineSize: `${pct}%` }}
                              />
                            </div>
                            <strong className="exp-bar-count">{n.execucoes} exec.</strong>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function EvolucaoChart({ historico, maxArea = 240 }) {
  if (!historico || historico.length < 2) return null
  const W = 860
  const H = 220
  const padL = 44
  const padR = 18
  const padT = 16
  const padB = 30

  const valores = historico.flatMap(p => [p.ref, p.inc])
  const minY = Math.max(180, Math.min(...valores) - 4)
  const maxY = maxArea

  const xPos = idx => padL + (idx / (historico.length - 1)) * (W - padL - padR)
  const yPos = val => padT + ((maxY - val) / Math.max(1, maxY - minY)) * (H - padT - padB)

  const ptsRef = historico.map((p, i) => `${xPos(i).toFixed(1)},${yPos(p.ref).toFixed(1)}`).join(' ')
  const ptsInc = historico.map((p, i) => `${xPos(i).toFixed(1)},${yPos(p.inc).toFixed(1)}`).join(' ')

  const ticksY = [minY, Math.round((minY + maxY) / 2), 235, 238, 240]
    .filter((v, i, a) => v >= minY && v <= maxY && a.indexOf(v) === i)
    .sort((a, b) => a - b)

  return (
    <div className="chart-box">
      <svg viewBox={`0 0 ${W} ${H}`} className="evolucao-svg" role="img" aria-label="Evolução da área ocupada por iteração">
        {ticksY.map(t => (
          <g key={t}>
            <line x1={padL} y1={yPos(t)} x2={W - padR} y2={yPos(t)} stroke="#e3ece4" strokeDasharray={t >= 238 ? '4 3' : undefined} />
            <text x={padL - 8} y={yPos(t) + 4} textAnchor="end" fontSize="11" fill="#64746b">{t}</text>
          </g>
        ))}

        <polyline fill="none" stroke="#85a892" strokeWidth="1.8" points={ptsRef} />
        <polyline fill="none" stroke="#2f7d46" strokeWidth="3" points={ptsInc} />

        <text x={W / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#64746b">
          Iterações ({historico[0].it} até {historico[historico.length - 1].it})
        </text>
      </svg>

      <div className="chart-legend">
        <span><i style={{ background: '#2f7d46' }} /> Incumbente (<code>inc</code> — melhor encontrada)</span>
        <span><i style={{ background: '#85a892' }} /> Solução de Referência (<code>ref</code> — exploração com Lista Tabu)</span>
      </div>
    </div>
  )
}
