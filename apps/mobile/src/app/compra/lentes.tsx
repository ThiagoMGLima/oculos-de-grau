import { Redirect, router } from 'expo-router';
import { Text, View } from 'react-native';

import { Aviso, Botao, Cartao, Etapas, Etiqueta, Paragrafo, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { NIVEIS_LENTE } from '@/demo/dados';
import { resumoDaCompra, useDemo } from '@/demo/estado';
import { formatarPreco, precoLente } from '@/demo/regras';
import { cores, espaco } from '@/demo/tema';

const TEXTO_FAIXA = { 1: 'até 4 graus', 2: 'de 4 a 6 graus', 3: 'acima de 6 graus' } as const;

export default function TelaLentes() {
  const { compra, atualizarCompra } = useDemo();
  const resumo = resumoDaCompra(compra);
  if (!resumo) return <Redirect href="/" />;
  if (!compra.receita) return <Redirect href="/compra/receita" />;

  const { otica, faixa, armacao } = resumo;

  return (
    <Tela
      rodape={
        <>
          {resumo.lente !== null && (
            <Text style={[base.corpo, { textAlign: 'center' }]}>
              Armação + lentes: <Text style={base.forte}>{formatarPreco(resumo.subtotal)}</Text>
            </Text>
          )}
          <Botao
            titulo="Continuar"
            desabilitado={resumo.lente === null}
            onPress={() => router.push('/compra/medidas')}
          />
        </>
      }
    >
      <Etapas atual="Lentes" />
      <Titulo>Escolha as lentes</Titulo>
      <Paragrafo suave>
        Preços da {otica.nome} para o seu grau ({TEXTO_FAIXA[faixa]}). Todas as lentes são para visão simples e
        feitas sob medida para a armação {armacao.nome}.
      </Paragrafo>

      {NIVEIS_LENTE.map((nivel) => {
        const preco = precoLente(nivel, otica, faixa);
        const selecionado = compra.lenteId === nivel.id;
        const disponivel = preco !== null;
        return (
          <Cartao
            key={nivel.id}
            selecionado={selecionado}
            onPress={disponivel ? () => atualizarCompra({ lenteId: nivel.id }) : undefined}
            style={!disponivel && { opacity: 0.5 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Text style={base.subtitulo}>{nivel.nome}</Text>
              <Text style={[base.subtitulo, { color: cores.primaria }]}>
                {disponivel ? `+ ${formatarPreco(preco)}` : 'Indisponível'}
              </Text>
            </View>
            <Text style={base.pequeno}>{nivel.resumo}</Text>
            <View style={{ gap: 2, marginTop: espaco.xs }}>
              {nivel.itens.map((item) => (
                <Text key={item} style={base.corpo}>
                  ✓ {item}
                </Text>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: espaco.sm, marginTop: espaco.xs }}>
              {nivel.diasExtras > 0 && <Etiqueta texto={`+${nivel.diasExtras} dia(s) de produção`} />}
              {nivel.id === 'fina' && faixa === 3 && <Etiqueta texto="Recomendada para o seu grau" tom="sucesso" />}
              {!disponivel && <Etiqueta texto="Não atende o seu grau" tom="alerta" />}
            </View>
          </Cartao>
        );
      })}

      <Aviso tom="primario">
        A {otica.nome} confere a sua receita e as medidas antes de começar a produção.
      </Aviso>
    </Tela>
  );
}
