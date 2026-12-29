import {defineField, defineType} from 'sanity'
import {textoSimples} from '../../src/lib/ordemReferencias.mjs'
import {citacaoRepetida, enderecoSemLink, possivelDuplicata, semDataDeAcesso, type Bloco} from '../referencias/verificacoes'

const blocos = (texto: unknown) => (texto ?? []) as Bloco[]

/** Uma obra da página "Referências". O site as ordena em ordem alfabética; a posição é o número da citação. */
export const referencia = defineType({
  name: 'referencia',
  title: 'Referência',
  type: 'document',
  fields: [
    defineField({
      name: 'citacaoCurta',
      title: 'Citação curta',
      type: 'string',
      description: 'Autor e ano, como na fonte das figuras. Ex.: "SBP, 2023b". Identifica a obra no Studio; não aparece no site.',
      validation: (rule) => [rule.required(), rule.custom(citacaoRepetida).warning()],
    }),
    defineField({
      name: 'texto',
      title: 'Referência completa',
      type: 'portableText',
      validation: (rule) => [
        rule.required(),
        rule.custom((texto) => enderecoSemLink(blocos(texto))).warning(),
        rule.custom((texto) => semDataDeAcesso(blocos(texto))).warning(),
        rule.custom((texto, contexto) => possivelDuplicata(blocos(texto), contexto)).warning(),
      ],
    }),
  ],
  preview: {
    select: {citacaoCurta: 'citacaoCurta', texto: 'texto'},
    prepare: ({citacaoCurta, texto}) => ({title: citacaoCurta, subtitle: textoSimples(blocos(texto))}),
  },
})
