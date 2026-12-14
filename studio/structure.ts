import {orderableDocumentListDeskItem} from '@sanity/orderable-document-list'
import type {StructureResolver} from 'sanity/structure'
import {ListaReferencias} from './referencias/ListaReferencias'

export const structure: StructureResolver = (S, context) =>
  S.list()
    .title('Cartilha')
    .items([
      // Arraste as seções para mudar a ordem da cartilha.
      orderableDocumentListDeskItem({type: 'secao', title: 'Seções (arraste para ordenar)', S, context}),
      // Lista comum, com campo de busca, para localizar uma seção pelo título.
      S.documentTypeListItem('secao')
        .title('Buscar seções')
        .child(
          S.documentTypeList('secao')
            .title('Buscar seções')
            .defaultOrdering([{field: 'orderRank', direction: 'asc'}]),
        ),
      S.divider(),
      // Lista própria, com o número de cada obra no site (ver ListaReferencias).
      S.documentTypeListItem('referencia')
        .title('Referências (obras)')
        .child(
          S.component(ListaReferencias)
            .id('referencias')
            .title('Referências (obras)')
            .child((id) => S.document().documentId(id).schemaType('referencia')),
        ),
    ])
