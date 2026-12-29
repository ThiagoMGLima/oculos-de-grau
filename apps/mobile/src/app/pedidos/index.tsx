import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { IlustracaoArmacao } from '@/demo/componentes/ilustracao-armacao';
import { Botao, Cartao, Paragrafo, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { useDemo } from '@/demo/estado';
import { formatarData, formatarPreco, TEXTO_STATUS } from '@/demo/regras';
import { espaco } from '@/demo/tema';

export default function TelaPedidos() {
  const { pedidos, zerar } = useDemo();

  return (
    <Tela>
      {pedidos.length === 0 && (
        <View style={{ gap: espaco.sm }}>
          <Titulo>Nenhum pedido ainda</Titulo>
          <Paragrafo suave>Escolha uma armação na vitrine para começar.</Paragrafo>
          <Botao titulo="Ver armações" onPress={() => router.replace('/')} />
        </View>
      )}
      {pedidos.map((p) => (
        <Cartao key={p.id} onPress={() => router.push({ pathname: '/pedidos/[id]', params: { id: p.id } })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
            <IlustracaoArmacao formato={p.armacao.formato} cor={p.cor.hex} largura={80} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[base.corpo, base.forte]}>
                #{p.id} · {p.armacao.nome}
              </Text>
              <Text style={base.pequeno}>
                {formatarData(p.criadoEm)} · {formatarPreco(p.valores.total)}
              </Text>
              <Text style={base.pequeno}>{TEXTO_STATUS[p.historico[p.historico.length - 1].status]}</Text>
            </View>
          </View>
        </Cartao>
      ))}
      {pedidos.length > 0 && (
        <Botao titulo="Recomeçar a demonstração" variante="texto" onPress={() => { zerar(); router.replace('/'); }} />
      )}
    </Tela>
  );
}
