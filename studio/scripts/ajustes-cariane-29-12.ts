/**
 * Ajustes nas referências pedidos pela Cariane em dezembro/2026:
 * - Caderneta brasileira da gestante: as duas entradas eram a mesma obra. A referencia-29
 *   recebe o texto completo e a referencia-31 é excluída (e sai da lista de ordem antiga,
 *   que o site não usa, mas que impediria a exclusão).
 * - Proteger e cuidar da saúde de adolescentes: acesso em 16 out. 2026.
 * - UNICEF: referência nova, sem local e sem data.
 *
 *   npx sanity exec scripts/ajustes-cariane-29-12.ts --with-user-token [-- --aplicar]
 */
import {aplicar, chave, client, semRascunhos} from './migracao'

const CADERNETA = 'referencia-29'
const DUPLICADA = 'referencia-31'
const PROTEGER = 'referencia-8'
const UNICEF = 'referencia-30'
const LISTA_ANTIGA = 'lista-referencias'

type Doc = {_id: string; _rev: string; texto: {children: {text: string}[]}[]}

const plano = (texto: Doc['texto']) => texto.map((b) => b.children.map((c) => c.text).join('')).join('\n')

// Referência no padrão das demais: título em itálico e endereço com link.
function referencia(antes: string, titulo: string, meio: string, url: string, fim: string) {
  const link = chave()
  const trecho = (text: string, marks: string[] = []) => ({_type: 'span', _key: chave(), text, marks})
  return [
    {
      _type: 'block',
      _key: chave(),
      style: 'normal',
      markDefs: [{_type: 'link', _key: link, href: url}],
      children: [trecho(antes), trecho(titulo, ['em']), trecho(meio), trecho(url, [link]), trecho(fim)],
    },
  ]
}

async function main() {
  const ids = [CADERNETA, DUPLICADA, PROTEGER, UNICEF]
  await semRascunhos([...ids, LISTA_ANTIGA])
  const docs = await client.fetch<Doc[]>(`*[_id in $ids]{_id, _rev, texto}`, {ids})
  const doc = (id: string, trecho: string) => {
    const achado = docs.find((d) => d._id === id)
    if (!achado || !plano(achado.texto).includes(trecho)) throw new Error(`${id} não é a obra esperada ("${trecho}").`)
    return achado
  }

  const outros = await client.fetch<string[]>(`*[references($id) && _id != $lista]._id`, {id: DUPLICADA, lista: LISTA_ANTIGA})
  if (outros.length) throw new Error(`${DUPLICADA} ainda é usada em ${outros.join(', ')}.`)

  const novos = [
    {
      doc: doc(CADERNETA, 'Caderneta brasileira da gestante'),
      texto: referencia(
        'BRASIL. Ministério da Saúde. Secretaria de Atenção Primária à Saúde. Departamento de Gestão do Cuidado Integral. ',
        'Caderneta brasileira da gestante',
        '. 1. ed. Brasília, DF: Ministério da Saúde, 2026. 108 p. Disponível em: ',
        'https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/s/saude-da-mulher/publicacoes/caderneta-brasileira-da-gestante.pdf',
        '. Acesso em: 27 dez. 2026.',
      ),
    },
    {
      doc: doc(PROTEGER, 'Acesso em: 8 jul. 2018.'),
      texto: referencia(
        'BRASIL. Ministério da Saúde. ',
        'Proteger e cuidar da saúde de adolescentes na atenção básica',
        '. 2. ed. Brasília, DF: Ministério da Saúde, 2018. Disponível em: ',
        'https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/s/saude-do-adolescente/saude-sexual-e-reprodutiva/ferramentas/saude_adolecentes.pdf/view',
        '. Acesso em: 16 out. 2026.',
      ),
    },
    {
      doc: doc(UNICEF, 'Seu guia do segundo trimestre'),
      texto: referencia(
        'UNICEF. ',
        'Seu guia do segundo trimestre',
        '. [S. l.]: UNICEF, [s. d.]. Disponível em: ',
        'https://www.unicef.org/brazil/seu-guia-do-segundo-trimestre',
        '. Acesso em: 26 dez. 2026.',
      ),
    },
  ]
  const duplicada = doc(DUPLICADA, 'Caderneta da gestante')

  const tx = client.transaction()
  for (const {doc: atual, texto} of novos) {
    console.log(`${atual._id}\n  - ${plano(atual.texto)}\n  + ${plano(texto)}`)
    tx.patch(atual._id, (p) => p.ifRevisionId(atual._rev).set({texto}))
  }
  console.log(`${DUPLICADA} (excluir)\n  - ${plano(duplicada.texto)}`)
  tx.patch(DUPLICADA, (p) => p.ifRevisionId(duplicada._rev).set({texto: duplicada.texto}))
  tx.patch(LISTA_ANTIGA, (p) => p.unset([`itens[_ref=="${DUPLICADA}"]`]))
  tx.delete(DUPLICADA)

  if (!aplicar) return console.log('\nSimulação. Para gravar: -- --aplicar')
  await tx.commit()
  console.log('\nGravado.')
}

main().catch((erro) => {
  console.error(erro)
  process.exit(1)
})
