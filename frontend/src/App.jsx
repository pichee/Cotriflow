import React, { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, Boxes, Building2, ChevronRight, ClipboardList, LogOut,
  Menu, Package, PanelLeftClose, PanelLeftOpen, Settings, ShoppingCart, Sparkles, Truck, UserRound, Users, X
} from 'lucide-react'
import api from './api'
import { isValidDocument, isValidEmail, normalizeDocument, normalizeEmail } from './validators'

const resources = {
  clientes: { title: 'Clientes', singular: 'Cliente', gender: 'm', endpoint: '/clientes', icon: Users, fields: [
    ['nome','Nome','text'], ['documento','CPF/CNPJ','text'], ['telefone','Telefone','text'], ['email','E-mail','email']
  ]},
  propriedades: { title: 'Propriedades', singular: 'Propriedade', gender: 'f', endpoint: '/propriedades', icon: Building2, fields: [
    ['nome','Nome da propriedade','text'], ['localizacao','Localização','text'], ['id_cliente','ID do cliente','number']
  ]},
  produtos: { title: 'Produtos', singular: 'Produto', gender: 'm', endpoint: '/produtos', icon: Package, fields: [
    ['nome','Nome','text'], ['tipo','Tipo','text'], ['peso_unidade','Peso por unidade','number']
  ]},
  usuarios: { title: 'Usuários', singular: 'Usuário', gender: 'm', endpoint: '/usuarios', icon: UserRound, fields: [
    ['nome','Nome','text'], ['documento','CPF/CNPJ','text'], ['email','E-mail','email'], ['senha','Senha','password'], ['tipo_usuario','Perfil (ADMIN/VENDEDOR)','text']
  ]},
  predicoes: { title: 'Predições', singular: 'Predição', gender: 'f', endpoint: '/predicoes', icon: Sparkles, fields: [
    ['cliente','Cliente','text'],
    ['animal','Animal','text'],
    ['quantidade_kg','Qtd (Kg)','number'],
    ['data_compra','Data Compra','date'],
    ['dias_previstos','Prev. Dias','number'],
    ['data_previsao','Data Prevista','date'],
    ['data_real','Data Real','date']
  ]}
}

function getUser() {
  try { return JSON.parse(localStorage.getItem('cotriflow_user') || 'null') } catch { return null }
}

function apiError(error, fallback) {
  const detail = error.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map(item => item.msg).filter(Boolean).join(' ') || fallback
  return fallback
}

function Protected({ children }) {
  return localStorage.getItem('cotriflow_token') ? children : <Navigate to="/login" replace />
}

function BrandLogo() {
  return (
    <div className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 64 48" width="38" height="29" fill="none">
        <path d="M10 34C10 19.64 19.85 8 32 8C44.15 8 54 19.64 54 34H10Z" fill="#FFD41D" />
        <path d="M25.5 34V29H21L26.5 11.5L31.5 29H27.5V34H25.5Z" fill="#187D3B" />
        <path d="M36.5 34V29H32.5L38 11.5L43 29H38.5V34H36.5Z" fill="#187D3B" />
        <path d="M6 31.5C15 39 34 39.5 58 32.5C47 41.5 22 44.5 6 31.5Z" fill="#1D8F44" />
      </svg>
    </div>
  )
}

function Login() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    const normalizedEmail = normalizeEmail(email)
    if (!isValidEmail(normalizedEmail)) {
      setError('Informe um e-mail válido.')
      return
    }
    setLoading(true); setError('')
    try {
      const body = new URLSearchParams()
      body.append('username', normalizedEmail); body.append('password', password)
      const { data } = await api.post('/auth/login', body, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      })
      localStorage.setItem('cotriflow_token', data.access_token)
      const me = data.usuario || (await api.get('/auth/me')).data
      localStorage.setItem('cotriflow_user', JSON.stringify(me))
      nav('/')
    } catch (err) {
      setError(apiError(err, 'Não foi possível entrar.'))
    } finally { setLoading(false) }
  }

  return <div className="login-page">
    <div className="login-card">
      <div className="brand brand-center"><BrandLogo /><div><b>CotriFlow</b><span>Gestão agropecuária</span></div></div>
      <h1>Bem-vindo</h1>
      <p className="muted">Entre para acessar o sistema.</p>
      <form onSubmit={submit}>
        <label>E-mail<input value={email} onChange={e=>setEmail(e.target.value)} type="email" required autoFocus /></label>
        <label>Senha<input value={password} onChange={e=>setPassword(e.target.value)} type="password" required /></label>
        {error && <div className="error">{error}</div>}
        <button className="primary full" disabled={loading}>{loading ? 'Entrando...' : 'Entrar'}</button>
      </form>
    </div>
  </div>
}

function Layout({ children }) {
  const loc = useLocation()
  const nav = useNavigate()
  const user = getUser()
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const links = [
    ['/', 'Dashboard', BarChart3],
    ['/clientes', 'Clientes', Users],
    ['/propriedades', 'Propriedades', Building2],
    ['/produtos', 'Produtos', Package],
    ['/pedidos', 'Pedidos', ShoppingCart],
    ['/predicoes', 'Predições', Sparkles],
  ]
  if (user?.tipo_usuario === 'ADMIN' || user?.tipo === 'ADMIN') links.push(['/usuarios','Usuários',UserRound])

  function logout() {
    api.post('/auth/logout').catch(()=>{})
    localStorage.clear(); nav('/login')
  }

  return <div className="app-shell">
    <aside
      className={`sidebar${open ? ' open' : ''}${collapsed ? ' collapsed' : ''}`}
      {...(collapsed && !open ? { inert: '' } : {})}
    >
      <div className="brand">
        <Link to="/" className="brand-link" onClick={()=>setOpen(false)}>
          <BrandLogo />
          <div><b>CotriFlow</b><span>Gestão agropecuária</span></div>
        </Link>
        <button
          type="button"
          className="icon sidebar-collapse-btn"
          onClick={()=>setCollapsed(true)}
          aria-expanded={!collapsed}
          aria-label="Menu lateral"
        >
          <PanelLeftClose size={19} aria-hidden="true" />
        </button>
        <button type="button" className="icon mobile-close" onClick={()=>setOpen(false)} aria-label="Fechar menu"><X size={20} aria-hidden="true"/></button>
      </div>
      <nav aria-label="Principal">{links.map(([to,label,Icon])=><Link key={to} to={to} onClick={()=>setOpen(false)} className={loc.pathname===to?'active':''}><Icon size={19} aria-hidden="true"/><span>{label}</span>{loc.pathname===to&&<ChevronRight size={16} className="nav-arrow" aria-hidden="true"/>}</Link>)}</nav>
      <div className="sidebar-bottom">
        <div className="user-mini"><div className="avatar">{(user?.nome||'U').slice(0,1).toUpperCase()}</div><div><b>{user?.nome||'Usuário'}</b><span>{user?.tipo_usuario||user?.tipo||''}</span></div></div>
        <button type="button" className="logout" onClick={logout}><LogOut size={18} aria-hidden="true"/> Sair</button>
      </div>
    </aside>
    <main className={collapsed ? 'main expanded' : 'main'}>
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="icon mobile-menu" onClick={()=>setOpen(true)} aria-label="Menu lateral"><Menu aria-hidden="true"/></button>
          {collapsed && (
            <button
              type="button"
              className="icon sidebar-open-btn"
              onClick={()=>setCollapsed(false)}
              aria-expanded={!collapsed}
              aria-label="Menu lateral"
            >
              <PanelLeftOpen size={19} aria-hidden="true" />
            </button>
          )}
          <div><span className="eyebrow">COTRIFLOW</span><h2>{links.find(x=>x[0]===loc.pathname)?.[1] || 'CotriFlow'}</h2></div>
        </div>
        <div className="top-user">{user?.nome||'Usuário'}</div>
      </header>
      <div className="content">{children}</div>
    </main>
  </div>
}

function Dashboard() {
  const [stats,setStats] = useState({clientes:0,propriedades:0,produtos:0,pedidos:0})
  useEffect(()=>{ Promise.all([
    api.get('/clientes'), api.get('/propriedades'), api.get('/produtos'), api.get('/pedidos')
  ]).then(([a,b,c,d])=>setStats({clientes:a.data.length,propriedades:b.data.length,produtos:c.data.length,pedidos:d.data.length})).catch(()=>{}) },[])
  return <><div className="hero"><div><span className="eyebrow">VISÃO GERAL</span><h1>Bom trabalho! 👋</h1><p>Acompanhe os principais dados da operação da CotriFlow.</p></div><div className="hero-icon"><Truck size={44}/></div></div>
  <div className="stats">
    <Stat icon={Users} label="Clientes" value={stats.clientes} to="/clientes"/>
    <Stat icon={Building2} label="Propriedades" value={stats.propriedades} to="/propriedades"/>
    <Stat icon={Package} label="Produtos" value={stats.produtos} to="/produtos"/>
    <Stat icon={ShoppingCart} label="Pedidos" value={stats.pedidos} to="/pedidos"/>
  </div>
  <div className="panel"><div className="panel-title"><div><h3>Acesso rápido</h3><p>Cadastre e consulte informações da operação.</p></div></div><div className="quick-grid">
    {linksQuick.map(([to,label,Icon])=><Link to={to} className="quick" key={to}><Icon/><span>{label}</span><ChevronRight/></Link>)}
  </div></div></>
}
const linksQuick=[['/clientes','Clientes',Users],['/propriedades','Propriedades',Building2],['/produtos','Produtos',Package],['/pedidos','Pedidos',ShoppingCart],['/predicoes','Predições',Sparkles]]

function Stat({icon:Icon,label,value,to}) { return <Link to={to} className="stat"><div className="stat-icon"><Icon size={22}/></div><div><span>{label}</span><strong>{value}</strong></div></Link> }

function formatCell(val, type) {
  if (val === null || val === undefined || val === '') return '—'
  if (type === 'date') {
    if (typeof val === 'string') {
      const first = val.replace('T', ' ').split(' ')[0]
      if (first && first.length === 10) return first
    }
    const d = new Date(val)
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  }
  return String(val)
}

function CrudPage({kind}) {
  const cfg=resources[kind], [rows,setRows]=useState([]), [loading,setLoading]=useState(true), [editing,setEditing]=useState(null), [q,setQ]=useState('')
  const [error,setError]=useState('')
  const [page,setPage]=useState(1)
  const pageSize=20
  async function load(){setLoading(true);try{const {data}=await api.get(cfg.endpoint);setRows(Array.isArray(data)?data:[])}catch(e){setError(e.response?.data?.detail||'Erro ao carregar.')}finally{setLoading(false)}}
  useEffect(()=>{setQ('');setPage(1);setError('');setEditing(null);load()},[kind])
  const filtered=useMemo(()=>rows.filter(r=>JSON.stringify(r).toLowerCase().includes(q.toLowerCase())),[rows,q])
  useEffect(()=>{setPage(1)},[q])
  const totalPages=Math.ceil(filtered.length/pageSize)||1
  const paginated=useMemo(()=>filtered.slice((page-1)*pageSize,page*pageSize),[filtered,page])
  async function remove(id){if(!confirm('Excluir este registro?'))return;try{await api.delete(`${cfg.endpoint}/${id}`);load()}catch(e){alert(e.response?.data?.detail||'Não foi possível excluir.')} }
  return <div>
    <div className="page-head"><div><span className="eyebrow">CADASTRO</span><h1>{cfg.title}</h1><p>Gerencie os registros de {cfg.title.toLowerCase()}.</p></div><button className="primary" onClick={()=>setEditing({})}>+ {cfg.gender === 'f' ? 'Nova' : 'Novo'} {cfg.singular || (cfg.title.endsWith('ões') ? cfg.title.slice(0, -3) + 'ão' : cfg.title.slice(0, -1))}</button></div>
    <div className="toolbar"><input placeholder={`Pesquisar ${cfg.title.toLowerCase()}...`} value={q} onChange={e=>setQ(e.target.value)}/></div>
    {error&&<div className="error">{error}</div>}
    <div className="table-wrap"><table><thead><tr>{cfg.fields.filter(f=>f[0]!=='senha').map(f=><th key={f[0]}>{f[1]}</th>)}<th>Ações</th></tr></thead><tbody>
      {loading?<tr><td colSpan="10" className="empty">Carregando...</td></tr>:filtered.length===0?<tr><td colSpan="10" className="empty">Nenhum registro encontrado.</td></tr>:paginated.map(r=><tr key={r.id||r.id_usuario||r.id_cliente||r.id_propriedade||r.id_produto||r.id_predicao}>
        {cfg.fields.filter(f=>f[0]!=='senha').map(f=><td key={f[0]}>{formatCell(r[f[0]], f[2])}</td>)}<td><button className="link-btn" onClick={()=>setEditing(r)}>Editar</button><button className="danger-btn" onClick={()=>remove(r.id||r.id_usuario||r.id_cliente||r.id_propriedade||r.id_produto||r.id_predicao)}>Excluir</button></td>
      </tr>)}
    </tbody></table></div>
    {filtered.length>pageSize&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:16,flexWrap:'wrap',gap:8}}>
      <span className="muted">Total: {filtered.length} registros (Página {page} de {totalPages})</span>
      <div style={{display:'flex',gap:8}}>
        <button className="secondary" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Anterior</button>
        <button className="secondary" disabled={page>=totalPages} onClick={()=>setPage(p=>p+1)}>Próxima</button>
      </div>
    </div>}
    {editing!==null&&<FormModal cfg={cfg} value={editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);load()}}/>}
  </div>
}

function FormModal({cfg,value,onClose,onSaved}) {
  const isPred = cfg.endpoint === '/predicoes'
  const isEdit = Boolean(value.id || value.id_usuario || value.id_cliente || value.id_propriedade || value.id_produto || value.id_predicao)
  const singularName = cfg.singular || (cfg.title.endsWith('ões') ? cfg.title.slice(0, -3) + 'ão' : cfg.title.slice(0, -1))
  const titlePrefix = isEdit ? 'Editar' : (cfg.gender === 'f' ? 'Nova' : 'Novo')

  const [form, setForm] = useState(() => {
    const init = { ...value }
    for (const [k, , t] of cfg.fields) {
      if (t === 'date' && init[k]) {
        const fmt = formatCell(init[k], 'date')
        init[k] = fmt === '—' ? '' : fmt
      }
    }
    return init
  })
  const [calculating, setCalculating] = useState(false)
  const [saving, setSaving] = useState(false), [error, setError] = useState('')

  function set(k, v) {
    setForm(x => ({ ...x, [k]: v }))
  }

  // Em predições, dias_previstos e data_previsao são calculados pela IA,
  // e data_real é preenchida automaticamente com a data da próxima compra do cliente.
  const formFields = useMemo(() => {
    if (!isPred) return cfg.fields
    return cfg.fields.filter(([k]) => k !== 'dias_previstos' && k !== 'data_previsao' && k !== 'data_real')
  }, [isPred, cfg.fields])

  useEffect(() => {
    if (!isPred) return
    if (!form.cliente || !form.data_compra || form.quantidade_kg === undefined || form.quantidade_kg === '') return
    let active = true
    setCalculating(true)
    const timer = setTimeout(() => {
      api.post('/predicoes/calcular', {
        cliente: String(form.cliente),
        animal: form.animal || null,
        quantidade_kg: Number(form.quantidade_kg),
        data_compra: form.data_compra,
        id_predicao: form.id_predicao || null
      }).then(({ data }) => {
        if (active) {
          setForm(x => ({ ...x, dias_previstos: data.dias_previstos, data_previsao: data.data_previsao }))
        }
      }).catch(() => {})
        .finally(() => {
          if (active) setCalculating(false)
        })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [isPred, form.cliente, form.animal, form.quantidade_kg, form.data_compra, form.id_predicao])

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (form.documento && !isValidDocument(form.documento)) {
      setError('Informe um CPF ou CNPJ válido.')
      return
    }
    if (form.email && !isValidEmail(form.email)) {
      setError('Informe um e-mail válido.')
      return
    }
    setSaving(true)
    try {
      const id = form.id || form.id_usuario || form.id_cliente || form.id_propriedade || form.id_produto || form.id_predicao
      const data = { ...form }
      for (const k of Object.keys(data)) if (data[k] === '') delete data[k]
      if (data.documento) data.documento = normalizeDocument(data.documento)
      if (data.email) data.email = normalizeEmail(data.email)
      if (!id && data.data_predicao) delete data.data_predicao
      if (id) await api.put(`${cfg.endpoint}/${id}`, data)
      else await api.post(cfg.endpoint, data)
      onSaved()
    } catch (e) {
      setError(apiError(e, 'Erro ao salvar.'))
    } finally {
      setSaving(false)
    }
  }

  return <div className="modal-backdrop"><div className="modal"><div className="modal-head"><h3>{titlePrefix} {singularName}</h3><button className="icon" onClick={onClose}><X/></button></div>
  <form onSubmit={submit}>
    {isPred && <datalist id="animais-cotriflow">{['Aves', 'Bovinos', 'Equinos', 'Ovinos', 'Peixes', 'Suinos'].map(a => <option key={a} value={a}/>)}</datalist>}
    {formFields.map(([key, label, type]) => (
      <label key={key}>
        {label}
        <input
          type={type}
          inputMode={key === 'documento' ? 'numeric' : undefined}
          maxLength={key === 'documento' ? 18 : undefined}
          list={isPred && key === 'animal' ? 'animais-cotriflow' : undefined}
          value={form[key] ?? ''}
          onChange={e => set(key, type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
          required={!value[key] && key !== 'senha' && key !== 'observacao' && key !== 'data_real'}
        />
      </label>
    ))}

    {isPred && (
      <div style={{
        background: 'rgba(27, 77, 62, 0.05)',
        border: '1px solid rgba(27, 77, 62, 0.18)',
        borderRadius: 8,
        padding: '12px 14px',
        marginTop: 6,
        marginBottom: 12
      }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#1b4d3e', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Previsão Automática (IA CotriFlow)</span>
          {calculating && <span style={{ fontSize: 11, color: '#6b7280', textTransform: 'none', fontWeight: 400 }}>Calculando modelo...</span>}
        </div>
        {form.dias_previstos && form.data_previsao ? (
          <div style={{ marginTop: 8, fontSize: 14, color: '#1f2937', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
              <div>
                <span style={{ color: '#4b5563', fontSize: 12, display: 'block' }}>Dias Previstos</span>
                <strong style={{ fontSize: 16, color: '#1b4d3e' }}>{form.dias_previstos} dias</strong>
              </div>
              <div>
                <span style={{ color: '#4b5563', fontSize: 12, display: 'block' }}>Data Prevista</span>
                <strong style={{ fontSize: 16, color: '#111827' }}>{formatCell(form.data_previsao, 'date')}</strong>
              </div>
            </div>
            {form.data_real && (
              <div style={{ fontSize: 13, color: '#374151', borderTop: '1px dashed rgba(27,77,62,0.2)', paddingTop: 6 }}>
                Próxima compra realizada (Data Real): <strong>{formatCell(form.data_real, 'date')}</strong>
              </div>
            )}
          </div>
        ) : (
          <div style={{ marginTop: 6, fontSize: 12, color: '#6b7280' }}>
            Preencha Cliente, Qtd e Data da Compra para gerar a previsão automaticamente pelo algoritmo.
          </div>
        )}
      </div>
    )}

    {error && <div className="error">{error}</div>}
    <div className="modal-actions">
      <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
      <button className="primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
    </div>
  </form></div></div>
}

function Pedidos() {
  const [rows,setRows]=useState([]),[clientes,setClientes]=useState([]),[loading,setLoading]=useState(true),[modal,setModal]=useState(false),[editingOrder,setEditingOrder]=useState(null),[q,setQ]=useState(''),[page,setPage]=useState(1)
  const pageSize=20
  async function load(){setLoading(true);try{const [p,c]=await Promise.all([api.get('/pedidos'),api.get('/clientes')]);setRows(Array.isArray(p.data)?p.data:[]);setClientes(Array.isArray(c.data)?c.data:[])}catch{}finally{setLoading(false)}}
  useEffect(()=>{load()},[])
  const filtered=useMemo(()=>rows.filter(r=>JSON.stringify(r).toLowerCase().includes(q.toLowerCase())),[rows,q])
  useEffect(()=>{setPage(1)},[q])
  const totalPages=Math.ceil(filtered.length/pageSize)||1
  const paginated=useMemo(()=>filtered.slice((page-1)*pageSize,page*pageSize),[filtered,page])
  async function status(id,status){try{await api.put(`/pedidos/${id}`,{status});load()}catch(e){alert(e.response?.data?.detail||'Erro ao atualizar status.')}}
  async function remove(id){if(!confirm('Excluir este pedido?'))return;try{await api.delete(`/pedidos/${id}`);load()}catch(e){alert(e.response?.data?.detail||'Não foi possível excluir.')}}
  return <><div className="page-head"><div><span className="eyebrow">OPERAÇÃO</span><h1>Pedidos</h1><p>Acompanhe pedidos e entregas.</p></div><button className="primary" onClick={()=>{setEditingOrder(null);setModal(true)}}>+ Novo pedido</button></div>
  <div className="toolbar"><input placeholder="Pesquisar pedidos por cliente, produto, endereço ou status..." value={q} onChange={e=>setQ(e.target.value)}/></div>
  <div className="table-wrap"><table><thead><tr><th>ID</th><th>Cliente</th><th>Produtos</th><th>Endereço de Entrega</th><th>Data</th><th>Peso Total (Kg)</th><th>Status</th><th>Ações</th></tr></thead><tbody>
    {loading?<tr><td colSpan="8" className="empty">Carregando...</td></tr>:filtered.length===0?<tr><td colSpan="8" className="empty">Nenhum pedido cadastrado.</td></tr>:paginated.map(r=><tr key={r.id_pedido||r.id}>
      <td>#{r.id_pedido||r.id}</td>
      <td>{r.cliente_nome||r.cliente?.nome||clientes.find(c=>(c.id_cliente||c.id)===(r.id_cliente||r.cliente_id))?.nome||r.id_cliente||'—'}</td>
      <td>{Array.isArray(r.produtos)&&r.produtos.length>0 ? r.produtos.map(p=>`${p.nome} (${p.quantidade}x)`).join(', ') : '—'}</td>
      <td>{r.endereco_entrega||'—'}</td>
      <td>{formatCell(r.data||r.data_pedido, 'date')}</td>
      <td>{r.peso_total??'—'}</td>
      <td><select className="status-select" value={r.status||'PENDENTE'} onChange={e=>status(r.id_pedido||r.id,e.target.value)}>{['PENDENTE','SEPARANDO','EM_ENTREGA','ENTREGUE','CANCELADO'].map(s=><option key={s}>{s}</option>)}</select></td>
      <td><button className="link-btn" onClick={()=>{setEditingOrder(r);setModal(true)}}>Editar</button><button className="danger-btn" onClick={()=>remove(r.id_pedido||r.id)}>Excluir</button></td>
    </tr>)}
  </tbody></table></div>
  {filtered.length>pageSize&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:16,flexWrap:'wrap',gap:8}}>
    <span className="muted">Total: {filtered.length} pedidos (Página {page} de {totalPages})</span>
    <div style={{display:'flex',gap:8}}>
      <button className="secondary" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Anterior</button>
      <button className="secondary" disabled={page>=totalPages} onClick={()=>setPage(p=>p+1)}>Próxima</button>
    </div>
  </div>}
  {modal&&<PedidoModal clientes={clientes} initialOrder={editingOrder} onClose={()=>{setModal(false);setEditingOrder(null)}} onSaved={()=>{setModal(false);setEditingOrder(null);load()}}/>}</>
}

function PedidoModal({clientes,initialOrder,onClose,onSaved}) {
  const isEdit = Boolean(initialOrder?.id_pedido || initialOrder?.id)
  const [form,setForm]=useState(()=>({
    id_cliente: initialOrder?.id_cliente || initialOrder?.cliente_id || '',
    endereco_entrega: initialOrder?.endereco_entrega || '',
    status: initialOrder?.status || 'PENDENTE'
  }))
  const [items,setItems]=useState(()=>{
    if (Array.isArray(initialOrder?.produtos) && initialOrder.produtos.length > 0) {
      return initialOrder.produtos.map(p => ({ id_produto: p.id_produto, quantidade: p.quantidade }))
    }
    return [{id_produto:'',quantidade:1}]
  })
  const [products,setProducts]=useState([]),[propriedades,setPropriedades]=useState([]),[saving,setSaving]=useState(false),[error,setError]=useState('')
  useEffect(()=>{
    api.get('/produtos').then(r=>setProducts(Array.isArray(r.data)?r.data:[])).catch(()=>{})
    api.get('/propriedades').then(r=>setPropriedades(Array.isArray(r.data)?r.data:[])).catch(()=>{})
  },[])
  function onSelectCliente(idCli) {
    const propCli = propriedades.find(p => Number(p.id_cliente) === Number(idCli))
    setForm(f => ({
      ...f,
      id_cliente: idCli,
      endereco_entrega: (!f.endereco_entrega && propCli) ? `${propCli.nome} — ${propCli.localizacao}` : f.endereco_entrega
    }))
  }
  function upd(i,k,v){setItems(a=>a.map((x,n)=>n===i?{...x,[k]:v}:x))}
  async function submit(e){
    e.preventDefault();setSaving(true);setError('')
    try{
      const payload = {
        id_cliente: Number(form.id_cliente),
        endereco_entrega: form.endereco_entrega,
        produtos: items.filter(x=>x.id_produto).map(x=>({id_produto:Number(x.id_produto),quantidade:Number(x.quantidade)}))
      }
      if (isEdit) {
        payload.status = form.status
        await api.put(`/pedidos/${initialOrder.id_pedido||initialOrder.id}`, payload)
      } else {
        await api.post('/pedidos', payload)
      }
      onSaved()
    }catch(e){setError(apiError(e,'Erro ao salvar pedido.'))}finally{setSaving(false)}
  }
  return <div className="modal-backdrop"><div className="modal wide"><div className="modal-head"><h3>{isEdit?'Editar pedido':'Novo pedido'}</h3><button className="icon" onClick={onClose}><X/></button></div><form onSubmit={submit}>
    <label>Cliente<select value={form.id_cliente} onChange={e=>onSelectCliente(e.target.value)} required><option value="">Selecione...</option>{clientes.map(c=><option key={c.id_cliente||c.id} value={c.id_cliente||c.id}>{c.nome}</option>)}</select></label>
    <label>Endereço de entrega<input value={form.endereco_entrega} onChange={e=>setForm({...form,endereco_entrega:e.target.value})} required/></label>
    {isEdit && <label>Status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['PENDENTE','SEPARANDO','EM_ENTREGA','ENTREGUE','CANCELADO'].map(s=><option key={s} value={s}>{s}</option>)}</select></label>}
    <h4>Produtos</h4>{items.map((it,i)=><div className="item-row" key={i}><select value={it.id_produto} onChange={e=>upd(i,'id_produto',e.target.value)} required><option value="">Produto...</option>{products.map(p=><option key={p.id_produto||p.id} value={p.id_produto||p.id}>{p.nome}</option>)}</select><input type="number" min="1" step="any" value={it.quantidade} onChange={e=>upd(i,'quantidade',e.target.value)} required/><button type="button" className="danger-btn" onClick={()=>setItems(a=>a.filter((_,n)=>n!==i))}>Remover</button></div>)}<button type="button" className="secondary" onClick={()=>setItems(a=>[...a,{id_produto:'',quantidade:1}])}>+ Produto</button>
    {error&&<div className="error">{error}</div>}<div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={saving}>{saving?'Salvando...':(isEdit?'Salvar alterações':'Criar pedido')}</button></div>
  </form></div></div>
}

function App() {
  return <Routes>
    <Route path="/login" element={<Login/>}/>
    <Route path="*" element={<Protected><Layout><Routes>
      <Route path="/" element={<Dashboard/>}/>
      <Route path="/clientes" element={<CrudPage kind="clientes"/>}/>
      <Route path="/propriedades" element={<CrudPage kind="propriedades"/>}/>
      <Route path="/produtos" element={<CrudPage kind="produtos"/>}/>
      <Route path="/usuarios" element={<CrudPage kind="usuarios"/>}/>
      <Route path="/predicoes" element={<CrudPage kind="predicoes"/>}/>
      <Route path="/pedidos" element={<Pedidos/>}/>
      <Route path="*" element={<Dashboard/>}/>
    </Routes></Layout></Protected>}/>
  </Routes>
}
export default App
