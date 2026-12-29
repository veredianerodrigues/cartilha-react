import type {ValidationContext} from 'sanity'
import {textoSimples} from '../../src/lib/ordemReferencias.mjs'

/** Avisos mostrados ao editar uma obra. Nenhum impede publicar: quem edita decide. */

type Trecho = {text?: string; marks?: string[]}
export type Bloco = {children?: Trecho[]; markDefs?: {_key: string; _type: string; href?: string}[]}
export type Obra = {_id: string; citacaoCurta?: string; texto: Bloco[]}

const OUTRAS_OBRAS = `*[_type == "referencia" && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && _id != $id]{
  _id, citacaoCurta, "texto": coalesce(texto, [])
}`

export const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const outrasObras = (contexto: ValidationContext) =>
  contexto
    .getClient({apiVersion: '2026-11-01'})
    .withConfig({perspective: 'raw'})
    .fetch<Obra[]>(OUTRAS_OBRAS, {id: (contexto.document?._id ?? '').replace(/^drafts\./, '')})

const ehLink = (bloco: Bloco, trecho: Trecho) =>
  Boolean(bloco.markDefs?.some((marca) => marca.href && trecho.marks?.includes(marca._key)))

export function enderecoSemLink(texto: Bloco[]) {
  const falta = texto.some((b) => b.children?.some((t) => /https?:\/\//.test(t.text ?? '') && !ehLink(b, t)))
  return falta ? 'Há um endereço que não é clicável. Selecione o endereço e aplique Link.' : true
}

export function semDataDeAcesso(texto: Bloco[]) {
  const corrido = textoSimples(texto)
  return /Disponível em:/i.test(corrido) && !/Acesso em:\s*\d/i.test(corrido)
    ? 'A obra tem endereço, mas falta a data de acesso. Ex.: "Acesso em: 27 dez. 2026."'
    : true
}

const enderecos = (texto: Bloco[]) =>
  texto.flatMap((b) => (b.markDefs ?? []).flatMap((m) => (m.href ? [m.href.replace(/\/$/, '')] : [])))

const autor = (texto: Bloco[]) => semAcento(textoSimples(texto).split('.')[0]).trim()

// Palavras com mais de 3 letras do trecho em itálico, que é o título.
function palavrasDoTitulo(texto: Bloco[]) {
  const titulo = texto
    .flatMap((b) => b.children ?? [])
    .filter((t) => t.marks?.includes('em'))
    .map((t) => t.text ?? '')
    .join(' ')
  return new Set<string>(semAcento(titulo).match(/[a-z]{4,}/g) ?? [])
}

/** Mesma obra: mesmo endereço, ou mesmo autor com um título contido no outro. */
export function parecida(texto: Bloco[], outra: Bloco[]) {
  const daOutra = enderecos(outra)
  if (enderecos(texto).some((href) => daOutra.includes(href))) return true
  if (autor(texto) !== autor(outra)) return false
  const [menor, maior] = [palavrasDoTitulo(texto), palavrasDoTitulo(outra)].sort((a, b) => a.size - b.size)
  return menor.size >= 2 && [...menor].every((palavra) => maior.has(palavra))
}

export async function possivelDuplicata(texto: Bloco[], contexto: ValidationContext) {
  const igual = (await outrasObras(contexto)).find((obra) => parecida(texto, obra.texto))
  return igual ? `Esta obra parece já estar cadastrada: "${textoSimples(igual.texto).slice(0, 160)}…"` : true
}

export async function citacaoRepetida(citacao: string | undefined, contexto: ValidationContext) {
  if (!citacao) return true
  const igual = (await outrasObras(contexto)).some((o) => semAcento(o.citacaoCurta ?? '') === semAcento(citacao))
  return igual ? 'Outra obra já usa esta citação. Diferencie com uma letra no ano. Ex.: "Brasil, 2022a".' : true
}
