import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { IlustracaoArmacao } from '@/demo/componentes/ilustracao-armacao';
import { Aviso, Botao, Cartao, LinhaValor, Rotulo, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { useDemo } from '@/demo/estado';
import { etapasDoPedido, formatarData, formatarMm, formatarPreco, TEXTO_STATUS } from '@/demo/regras';
import { cores, espaco } from '@/demo/tema';

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export default function TelaPedido() {
  const { id, novo } = useLocalSearchParams<{ id: string; novo?: string }>();
  const { pedidos, avancarPedido } = useDemo();
  const pedido = pedidos.find((p) => p.id === id);

  if (!pedido) {
    return (
      <Tela>
        <Titulo>Pedido não encontrado</Titulo>
        <Botao titulo="Ver todas as óticas" onPress={() => router.replace('/')} />
      </Tela>
    );
  }

  const etapas = etapasDoPedido(pedido.entrega);
  const atual = pedido.historico[pedido.historico.length - 1].status;
  const indiceAtual = etapas.indexOf(atual);
  const concluido = indiceAtual === etapas.length - 1;
  const quando = (status: string) => pedido.historico.find((h) => h.status === status)?.em;

  return (
    <Tela
      rodape={
        <>
          {!concluido && (
            <Botao
              titulo="Simular próximo passo da ótica"
              variante="secundario"
              onPress={() => avancarPedido(pedido.id)}
            />
          )}
          <Botao titulo="Voltar para as óticas" variante="texto" onPress={() => (router.canDismiss() ? router.dismissAll() : router.replace('/'))} />
        </>
      }
    >
      <Stack.Screen options={{ title: `Pedido #${pedido.id}` }} />
      {novo && atual === 'aguardando_aceite' && (
        <Aviso tom="sucesso">Pedido confirmado! A {pedido.otica.nome} tem até 1 dia útil para aceitar.</Aviso>
      )}

      <View style={{ gap: espaco.xs }}>
        <Text style={base.rotulo}>Situação</Text>
        <Titulo>{TEXTO_STATUS[atual]}</Titulo>
        <Text style={base.pequeno}>
          {concluido ? 'Aproveite os óculos novos!' : `Previsão: ${formatarData(pedido.previsao)}`}
        </Text>
      </View>

      <Cartao>
        {etapas.map((status, i) => {
          const feito = i <= indiceAtual;
          const em = quando(status);
          return (
            <View key={status} style={estilos.etapa}>
              <View style={{ alignItems: 'center' }}>
                <View style={[estilos.ponto, feito && estilos.pontoFeito]} />
                {i < etapas.length - 1 && <View style={[estilos.traco, i < indiceAtual && estilos.tracoFeito]} />}
              </View>
              <View style={{ flex: 1, paddingBottom: espaco.lg }}>
                <Text style={[base.corpo, feito ? base.forte : { color: cores.textoSuave }]}>{TEXTO_STATUS[status]}</Text>
                {em && <Text style={base.pequeno}>{`${formatarData(em)} · ${hora(em)}`}</Text>}
              </View>
            </View>
          );
        })}
      </Cartao>

      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <IlustracaoArmacao formato={pedido.armacao.formato} cor={pedido.cor.hex} largura={96} />
          <View style={{ flex: 1 }}>
            <Text style={[base.corpo, base.forte]}>
              {pedido.armacao.nome} · {pedido.cor.nome}
            </Text>
            <Text style={base.pequeno}>Lentes {pedido.lente.nome}</Text>
          </View>
        </View>
        <Rotulo>Ótica</Rotulo>
        <Text style={base.corpo}>{pedido.otica.nome}</Text>
        <Text style={base.pequeno}>{pedido.otica.endereco}</Text>
        <Rotulo>Enviado para a ótica</Rotulo>
        <LinhaValor rotulo="Receita" valor={pedido.receita.fotoUri ? 'Valores + foto original' : 'Valores digitados'} />
        <LinhaValor
          rotulo={pedido.medidas.origem === 'app' ? 'DNP medida pelo celular' : 'DNP informada'}
          valor={`${formatarMm(pedido.medidas.dnpOD)} / ${formatarMm(pedido.medidas.dnpOE)}`}
        />
        <LinhaValor rotulo="Total pago" valor={formatarPreco(pedido.valores.total)} forte />
      </Cartao>

      {!concluido && (
        <Text style={[base.pequeno, { textAlign: 'center' }]}>
          Na versão real, você recebe cada atualização por notificação e e-mail.
        </Text>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  etapa: { flexDirection: 'row', gap: espaco.md },
  ponto: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: cores.borda, backgroundColor: cores.superficie, marginTop: 3 },
  pontoFeito: { backgroundColor: cores.primaria, borderColor: cores.primaria },
  traco: { width: 2, flex: 1, backgroundColor: cores.borda, marginVertical: 2 },
  tracoFeito: { backgroundColor: cores.primaria },
});
