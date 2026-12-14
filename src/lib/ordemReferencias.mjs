// Ordem da lista de referências: alfabética (ABNT), ignorando acentos e maiúsculas. A
// posição é o número exibido nas citações. Usada pelo servidor do site e pela lista de
// referências do Studio, para os dois mostrarem sempre o mesmo número.

/**
 * Texto corrido de um campo Portable Text.
 * @param {{children?: {text?: string}[]}[]} texto
 * @returns {string}
 */
export const textoSimples = (texto) =>
  texto.map((b) => (b.children ?? []).map((c) => c.text ?? '').join('')).join(' ')

/**
 * @template {{texto: {children?: {text?: string}[]}[]}} T
 * @param {T[]} referencias
 * @returns {T[]}
 */
export const ordenarReferencias = (referencias) =>
  [...referencias].sort((a, b) =>
    textoSimples(a.texto).localeCompare(textoSimples(b.texto), 'pt-BR', {sensitivity: 'base'}),
  )
