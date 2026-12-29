import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Botao, Campo, Cartao, Etapas, Etiqueta, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { resumoDaCompra, useDemo } from '@/demo/estado';
import { calcularFrete, diasAteEntrega, formatarData, formatarPreco, FRETES, somarDiasUteis } from '@/demo/regras';
import { cores, espaco } from '@/demo/tema';
import type { Entrega } from '@/demo/tipos';

const cepValido = (cep: string) => /^\d{5}-?\d{3}$/.test(cep.trim());

export default function TelaEntrega() {
  const { compra, atualizarCompra } = useDemo();
  const [cep, setCep] = useState(compra.entrega?.tipo === 'envio' ? compra.entrega.cep : '');
  const resumo = resumoDaCompra(compra);
  if (!resumo || !resumo.nivel) return <Redirect href="/" />;
  if (!compra.medidas) return <Redirect href="/compra/medidas" />;

  const { otica, nivel, subtotal } = resumo;
  const escolhida = compra.entrega;
  const previsao = (e: Entrega) =>
    formatarData(somarDiasUteis(new Date(), diasAteEntrega(otica, nivel, e)).toISOString());

  const opcoesEnvio: Entrega[] = (['pac', 'sedex'] as const).map((servico) => ({ tipo: 'envio', servico, cep }));
  const retirada: Entrega = { tipo: 'retirada' };
  const pronta = escolhida && (escolhida.tipo === 'retirada' || cepValido(escolhida.cep));

  return (
    <Tela rodape={<Botao titulo="Continuar" desabilitado={!pronta} onPress={() => router.push('/compra/pagamento')} />}>
      <Etapas atual="Entrega" />
      <Titulo>Como quer receber?</Titulo>

      <Cartao selecionado={escolhida?.tipo === 'retirada'} onPress={() => atualizarCompra({ entrega: retirada })}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={base.subtitulo}>Retirar na ótica</Text>
          <Text style={[base.subtitulo, { color: cores.sucesso }]}>Grátis</Text>
        </View>
        <Text style={base.pequeno}>
          {otica.nome} · {otica.endereco}
        </Text>
        <Etiqueta texto={`Pronto até ${previsao(retirada)}`} tom="primario" />
        <Text style={base.pequeno}>Na retirada, a ótica ajusta a armação no seu rosto.</Text>
      </Cartao>

      <Cartao selecionado={escolhida?.tipo === 'envio'}>
        <Text style={base.subtitulo}>Receber em casa</Text>
        <Campo
          rotulo="CEP"
          value={cep}
          onChangeText={(t) => {
            setCep(t);
            if (escolhida?.tipo === 'envio') atualizarCompra({ entrega: { ...escolhida, cep: t } });
          }}
          placeholder="00000-000"
          inputMode="numeric"
          erro={cep && !cepValido(cep) ? 'CEP inválido' : null}
        />
        {cepValido(cep) && (
          <View style={{ gap: espaco.sm, marginTop: espaco.xs }}>
            {opcoesEnvio.map((e) => {
              if (e.tipo !== 'envio') return null;
              const frete = calcularFrete(e, otica, subtotal);
              const ativa = escolhida?.tipo === 'envio' && escolhida.servico === e.servico;
              return (
                <Cartao key={e.servico} selecionado={ativa} onPress={() => atualizarCompra({ entrega: e })}
                  style={{ backgroundColor: cores.fundo, padding: espaco.md }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[base.corpo, base.forte]}>{FRETES[e.servico].nome}</Text>
                    <Text style={[base.corpo, base.forte, frete === 0 && { color: cores.sucesso }]}>
                      {frete === 0 ? 'Grátis' : formatarPreco(frete)}
                    </Text>
                  </View>
                  <Text style={base.pequeno}>Chega até {previsao(e)}</Text>
                </Cartao>
              );
            })}
            <Text style={base.pequeno}>Prazo conta o aceite da ótica, a produção das lentes e o transporte.</Text>
          </View>
        )}
      </Cartao>
    </Tela>
  );
}
