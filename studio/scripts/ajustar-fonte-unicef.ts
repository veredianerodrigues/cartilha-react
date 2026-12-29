/**
 * Fontes de "As mudanças na gestação": "Unicef Brasil" passa a "UNICEF", como na referência.
 * Pedido da Cariane em 29/12/2026.
 *
 *   npx sanity exec scripts/ajustar-fonte-unicef.ts --with-user-token [-- --aplicar]
 */
import {aplicar, client, semRascunhos} from './migracao'

type Secao = {_id: string; _rev: string; blocos: unknown}

function trocas(valor: unknown, caminho: string): [string, string][] {
  if (Array.isArray(valor)) return valor.flatMap((item) => trocas(item, `${caminho}[_key=="${item?._key}"]`))
  if (!valor || typeof valor !== 'object') return []
  return Object.entries(valor).flatMap(([campo, filho]): [string, string][] =>
    campo === 'fonte' && typeof filho === 'string' && filho.includes('Unicef Brasil')
      ? [[`${caminho}.fonte`, filho.replaceAll('Unicef Brasil', 'UNICEF')]]
      : trocas(filho, `${caminho}.${campo}`),
  )
}

async function main() {
  const secoes = await client.fetch<Secao[]>(
    `*[_type == "secao" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]{_id, _rev, blocos}`,
  )
  const tx = client.transaction()
  const alteradas: string[] = []
  for (const secao of secoes) {
    const campos = trocas(secao.blocos, 'blocos')
    if (!campos.length) continue
    for (const [, fonte] of campos) console.log(`${secao._id}: ${fonte}`)
    tx.patch(secao._id, (p) => p.ifRevisionId(secao._rev).set(Object.fromEntries(campos)))
    alteradas.push(secao._id)
  }
  if (!alteradas.length) return console.log('Nada a trocar.')
  await semRascunhos(alteradas)
  if (!aplicar) return console.log('\nSimulação. Para gravar: -- --aplicar')
  await tx.commit()
  console.log('\nGravado.')
}

main().catch((erro) => {
  console.error(erro)
  process.exit(1)
})
