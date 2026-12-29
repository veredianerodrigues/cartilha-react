/**
 * Preenche a citação curta de cada obra e liga às fontes das figuras e dos quadros as obras
 * que elas citam. O texto das fontes não muda. Citações ambíguas ficam sem ligação e são
 * listadas no fim, para a cliente decidir: WHO (2022), SBP (2023), Ministério da Saúde
 * (2022) e o Brasil (2026) da seção Menstruação.
 *
 *   npx sanity exec scripts/ligar-obras-fontes.ts --with-user-token [-- --aplicar]
 */
import {parecida, enderecoSemLink, semDataDeAcesso, type Obra} from '../referencias/verificacoes'
import {aplicar, chave, client, semRascunhos} from './migracao'

const PROTOCOLOS_2016 = 'c93249c0-9610-4526-8790-1e2cf2cf3995'

const CITACOES: Record<string, string> = {
  [PROTOCOLOS_2016]: 'Brasil, 2016',
  'referencia-1': 'Alves; Bezerra, 2020',
  'referencia-2': 'Bacil; Silva; Mazzardo, 2020',
  'referencia-3': 'Brasil, 2010',
  'referencia-4': 'Brasil, 2012a',
  'referencia-5': 'Brasil, 2012b',
  'referencia-6': 'Brasil, 2022a',
  'referencia-7': 'Brasil, 2017',
  'referencia-8': 'Brasil, 2018',
  'referencia-9': 'Brasil, 2022b',
  'referencia-10': 'Castilho; Mattos; Pedrosa, 2024',
  'referencia-11': 'Febrasgo, 2017',
  'referencia-12': 'Febrasgo, 2025',
  'referencia-13': 'Finotti, 2015',
  'referencia-14': 'Gemelli; Farias; Spritzer, 2020',
  'referencia-15': 'Graber, 2025',
  'referencia-16': 'Guyton; Hall, 2021',
  'referencia-17': 'Krishna; Witchel, 2024',
  'referencia-18': 'Marshall; Tanner, 1970',
  'referencia-19': 'OMS, 2022',
  'referencia-20': 'Rezende Filho; Montenegro, 2022',
  'referencia-21': 'Sartor; Fiorin; Sulzbacher, 2025',
  'referencia-22': 'SBP, 2023a',
  'referencia-23': 'SBP, 2023b',
  'referencia-24': 'WHO, 2024',
  'referencia-25': 'BioWink, 2026',
  'referencia-26': 'Neiman, 2019',
  'referencia-27': 'Brasil, [s. d.]',
  'referencia-28': 'Wang; Tang; Jin, 2025',
  'referencia-29': 'Brasil, 2026',
  'referencia-30': 'Unicef, [s. d.]',
  'referencia-32': 'Pinheiro; Pereira; Freitas, 2019',
  'referencia-33': 'Favier Torres et al., 2018',
}

// Como cada obra aparece escrita nas fontes.
const PADROES: [RegExp, string[]][] = [
  [/Brasil \(2010\)/, ['referencia-3']],
  [/Brasil \(2012a[,)]/, ['referencia-4']],
  [/Brasil \(2012b[,)]/, ['referencia-5']],
  [/Brasil \(2016, 2026\)/, [PROTOCOLOS_2016, 'referencia-29']],
  [/Brasil \(2018\)/, ['referencia-8']],
  [/Brasil \(2022b\)/, ['referencia-9']],
  [/(Brasil|Ministério da Saúde) \(2026\)/, ['referencia-29']],
  [/Bacil; Silva; Mazzardo \(2020\)/, ['referencia-2']],
  [/Febrasgo \(2017; 2025\)/, ['referencia-11', 'referencia-12']],
  [/Gemelli et al\. \(2020\)/, ['referencia-14']],
  [/Krishna(;| e) Witchel \(2024\)/, ['referencia-17']],
  [/OMS \(2022\)/, ['referencia-19']],
  [/Rezende Filho; Montenegro \(2022\)/, ['referencia-20']],
  [/SBP \(2023a\)/, ['referencia-22']],
  [/SBP \(2023b\)/, ['referencia-23']],
  [/Unicef Brasil/, ['referencia-30']],
]

const AMBIGUAS = [/WHO \(2022\)/, /SBP \(2023\)/, /Ministério da Saúde \(2022\)/]
const SECAO_MENSTRUACAO = 'menstruacao'

type No = {[campo: string]: unknown}
type Secao = {_id: string; _rev: string; slug: string; blocos: No[]}

// Percorre os blocos e devolve o caminho de cada objeto que tem uma fonte.
function fontes(valor: unknown, caminho: string): {caminho: string; fonte: string; obras?: unknown}[] {
  if (Array.isArray(valor)) return valor.flatMap((item) => fontes(item, `${caminho}[_key=="${item?._key}"]`))
  if (!valor || typeof valor !== 'object') return []
  const no = valor as No
  return [
    ...(typeof no.fonte === 'string' && no.fonte.trim() ? [{caminho, fonte: no.fonte, obras: no.obras}] : []),
    ...Object.entries(no).flatMap(([campo, filho]) => fontes(filho, `${caminho}.${campo}`)),
  ]
}

async function main() {
  const obras = await client.fetch<(Obra & {_rev: string})[]>(
    `*[_type == "referencia" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{_id, _rev, citacaoCurta, "texto": coalesce(texto, [])}`,
  )
  const secoes = await client.fetch<Secao[]>(
    `*[_type == "secao" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(orderRank asc) {_id, _rev, "slug": slug.current, "blocos": coalesce(blocos, [])}`,
  )
  const semCitacao = obras.filter((o) => !CITACOES[o._id]).map((o) => o._id)
  const inexistentes = Object.keys(CITACOES).filter((id) => !obras.some((o) => o._id === id))
  if (semCitacao.length || inexistentes.length) {
    throw new Error(`Cadastro mudou. Sem citação: ${semCitacao}. Não existem: ${inexistentes}.`)
  }

  const tx = client.transaction()
  const alterados: string[] = []
  for (const obra of obras.filter((o) => !o.citacaoCurta)) {
    tx.patch(obra._id, (p) => p.ifRevisionId(obra._rev).set({citacaoCurta: CITACOES[obra._id]}))
    alterados.push(obra._id)
  }
  console.log(`Citações curtas a preencher: ${alterados.length} de ${obras.length}`)

  const usadas = new Set<string>()
  const pendentes: string[] = []
  let ligadas = 0
  for (const secao of secoes) {
    const campos: Record<string, unknown> = {}
    for (const {caminho, fonte, obras: atuais} of fontes(secao.blocos, 'blocos')) {
      const duvidaBrasil = secao.slug === SECAO_MENSTRUACAO && /Brasil \(2026\)/.test(fonte)
      if (duvidaBrasil || AMBIGUAS.some((p) => p.test(fonte))) pendentes.push(`${secao.slug}: ${fonte}`)
      const ids = duvidaBrasil ? [] : PADROES.flatMap(([padrao, alvo]) => (padrao.test(fonte) ? alvo : []))
      if (!ids.length || atuais) continue
      ids.forEach((id) => usadas.add(id))
      ligadas++
      campos[`${caminho}.obras`] = ids.map((id) => ({_type: 'reference', _key: chave(), _ref: id}))
      console.log(`${secao.slug} | ${fonte}\n    -> ${ids.map((id) => CITACOES[id]).join(' + ')}`)
    }
    if (!Object.keys(campos).length) continue
    tx.patch(secao._id, (p) => p.ifRevisionId(secao._rev).set(campos))
    alterados.push(secao._id)
  }

  console.log(`\nFontes ligadas: ${ligadas}`)
  console.log(`Fontes com citação ambígua (${pendentes.length}):\n  ${pendentes.join('\n  ')}`)
  console.log(`Obras sem ligação: ${obras.filter((o) => !usadas.has(o._id)).map((o) => CITACOES[o._id]).join(' | ')}`)

  console.log('\nAvisos que o Studio mostrará hoje:')
  for (const obra of obras) {
    const iguais = obras.filter((o) => o._id !== obra._id && parecida(obra.texto, o.texto)).map((o) => CITACOES[o._id])
    const avisos = [enderecoSemLink(obra.texto), semDataDeAcesso(obra.texto), iguais.length ? `parecida com ${iguais}` : true]
    for (const aviso of avisos) if (aviso !== true) console.log(`  ${CITACOES[obra._id]}: ${aviso}`)
  }

  await semRascunhos(alterados)
  if (!aplicar) return console.log('\nSimulação. Para gravar: -- --aplicar')
  await tx.commit()
  console.log('\nGravado.')
}

main().catch((erro) => {
  console.error(erro)
  process.exit(1)
})
