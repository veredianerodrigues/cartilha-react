import {useEffect, useMemo, useState, type CSSProperties} from 'react'
import {useClient} from 'sanity'
import {usePaneRouter} from 'sanity/structure'
import {ordenarReferencias, textoSimples} from '../../src/lib/ordemReferencias.mjs'

/**
 * Lista de obras com o número que aparece no site. As listas padrão do Studio não aceitam
 * um número calculado e cortam o texto em uma linha, o que deixa iguais as obras do mesmo
 * autor. O número vem só das obras publicadas, como no site.
 */

type Referencia = {_id: string; texto: {children?: {text?: string}[]}[]}
type Linha = {id: string; numero?: number; texto: string; editada: boolean}

const CONSULTA = '*[_type == "referencia" && !(_id in path("versions.**"))]{_id, "texto": coalesce(texto, [])}'
const PREFIXO_RASCUNHO = 'drafts.'
const LINHA = '1px solid rgba(128, 128, 128, 0.35)'

// O ChildLink não aceita estilo: ele vai no elemento de dentro. Os "inline-*" evitam que o
// sublinhado do link passe para o texto.
const estilos: Record<string, CSSProperties> = {
  raiz: {height: '100%', overflowY: 'auto', fontSize: 13, lineHeight: 1.45},
  topo: {position: 'sticky', top: 0, zIndex: 1, display: 'flex', gap: 8, padding: 12, borderBottom: LINHA, background: 'var(--card-bg-color)'},
  busca: {flex: 1, minWidth: 0, padding: '8px 10px', border: LINHA, borderRadius: 6, background: 'transparent', color: 'inherit', font: 'inherit'},
  nova: {display: 'inline-block', padding: '8px 12px', border: LINHA, borderRadius: 6, color: 'var(--card-fg-color)', fontWeight: 600, whiteSpace: 'nowrap'},
  item: {display: 'inline-grid', boxSizing: 'border-box', width: '100%', verticalAlign: 'top', gridTemplateColumns: '32px minmax(0, 1fr)', gap: 8, padding: '10px 12px', borderBottom: LINHA, color: 'var(--card-fg-color)', overflowWrap: 'anywhere'},
  aberto: {background: 'rgba(34, 118, 210, 0.18)'},
  numero: {fontWeight: 700, fontSize: 15, textAlign: 'right', fontVariantNumeric: 'tabular-nums'},
  aviso: {display: 'block', marginTop: 4, fontSize: 12, fontStyle: 'italic', opacity: 0.75},
  mensagem: {margin: 0, padding: 16},
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function montarLinhas(documentos: Referencia[]): Linha[] {
  const rascunhos = documentos.filter((d) => d._id.startsWith(PREFIXO_RASCUNHO))
  const publicadas = documentos.filter((d) => !d._id.startsWith(PREFIXO_RASCUNHO))
  const idsPublicadas = new Set(publicadas.map((d) => d._id))
  const idsRascunhos = new Set(rascunhos.map((d) => d._id.slice(PREFIXO_RASCUNHO.length)))

  return [
    ...ordenarReferencias(publicadas).map((d, i) => ({
      id: d._id,
      numero: i + 1,
      texto: textoSimples(d.texto),
      editada: idsRascunhos.has(d._id),
    })),
    ...rascunhos
      .map((d) => ({id: d._id.slice(PREFIXO_RASCUNHO.length), texto: textoSimples(d.texto), editada: true}))
      .filter((d) => !idsPublicadas.has(d.id)),
  ]
}

// Só um número que existe na lista ("5") busca pela posição; o resto ("2024", "gestante")
// busca no texto, com todas as palavras digitadas em qualquer ordem.
function filtrar(linhas: Linha[], busca: string) {
  const termo = busca.trim()
  const porNumero = linhas.filter((l) => l.numero !== undefined && String(l.numero) === termo)
  if (porNumero.length > 0) return porNumero
  const palavras = semAcento(termo).split(/\s+/)
  return linhas.filter((l) => palavras.every((p) => semAcento(l.texto).includes(p)))
}

export function ListaReferencias() {
  const client = useClient({apiVersion: '2026-11-01'})
  const {ChildLink, groupIndex, routerPanesState} = usePaneRouter()
  const [documentos, setDocumentos] = useState<Referencia[]>()
  const [erro, setErro] = useState<string>()
  const [busca, setBusca] = useState('')
  const [idNova, setIdNova] = useState(() => crypto.randomUUID())

  useEffect(() => {
    const bruto = client.withConfig({perspective: 'raw'})
    const falhou = (e: Error) => setErro(e.message)
    const carregar = () =>
      bruto.fetch<Referencia[]>(CONSULTA).then((resultado) => {
        setDocumentos(resultado)
        setErro(undefined)
      }, falhou)
    // "welcome" chega ao conectar (e reconectar): é quando a lista é carregada.
    const escuta = bruto
      .listen(CONSULTA, {}, {events: ['welcome', 'mutation'], visibility: 'query', includeResult: false})
      .subscribe({next: carregar, error: falhou})
    return () => escuta.unsubscribe()
  }, [client])

  const linhas = useMemo(() => montarLinhas(documentos ?? []), [documentos])
  const visiveis = filtrar(linhas, busca)
  const idAberto = routerPanesState[groupIndex + 1]?.[0]?.id

  return (
    <div style={estilos.raiz}>
      <div style={estilos.topo}>
        <input
          type="search"
          aria-label="Buscar referência"
          placeholder="Número ou palavras da obra"
          value={busca}
          onChange={(e) => setBusca(e.currentTarget.value)}
          style={estilos.busca}
        />
        <span onClick={() => setIdNova(crypto.randomUUID())}>
          <ChildLink childId={idNova}>
            <span style={estilos.nova}>+ Nova</span>
          </ChildLink>
        </span>
      </div>
      {erro && (
        <p role="alert" style={estilos.mensagem}>
          Não foi possível carregar as referências: {erro}
        </p>
      )}
      {!erro && !documentos && <p style={estilos.mensagem}>Carregando…</p>}
      {documentos && visiveis.length === 0 && <p style={estilos.mensagem}>Nenhuma referência encontrada.</p>}
      {visiveis.map((linha) => (
        <ChildLink key={linha.id} childId={linha.id}>
          <span style={linha.id === idAberto ? {...estilos.item, ...estilos.aberto} : estilos.item}>
            <span style={estilos.numero}>{linha.numero ?? '–'}</span>
            <span>
              {linha.texto || 'Sem texto'}
              {linha.editada && (
                <span style={estilos.aviso}>
                  {linha.numero ? 'Há alterações não publicadas' : 'Ainda não publicada: recebe o número ao publicar'}
                </span>
              )}
            </span>
          </span>
        </ChildLink>
      ))}
    </div>
  )
}
