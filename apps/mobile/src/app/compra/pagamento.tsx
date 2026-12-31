import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { IlustracaoArmacao } from '@/demo/componentes/ilustracao-armacao';
import {
  Aviso,
  Botao,
  Cartao,
  Etapas,
  LinhaValor,
  Rotulo,
  Separador,
  Tela,
  Titulo,
  estilos as base,
} from '@/demo/componentes/ui';
import { resumoDaCompra, useDemo } from '@/demo/estado';
import { FRETES, formatarGrau, formatarMm, formatarPreco, opcoesParcelamento } from '@/demo/regras';
import { espaco } from '@/demo/tema';
import type { FormaPagamento, Olho } from '@/demo/tipos';

const textoOlho = (o: Olho) =>
  `${formatarGrau(o.esferico)}${o.cilindrico ? ` ${formatarGrau(o.cilindrico)} × ${o.eixo}°` : ''}`;

export default function TelaPagamento() {
  const { compra, concluirCompra } = useDemo();
  const [forma, setForma] = useState<FormaPagamento>({ tipo: 'pix' });
  const [processando, setProcessando] = useState(false);
  const resumo = resumoDaCompra(compra);
  if (!resumo || !resumo.nivel || resumo.lente === null) return <Redirect href="/" />;
  if (!compra.entrega || !compra.receita || !compra.medidas) return <Redirect href="/compra/entrega" />;

  const { armacao, cor, otica, nivel, total } = resumo;
  const { receita, medidas, entrega } = compra;
  const parcelas = opcoesParcelamento(total, otica.parcelasSemJuros);

  function pagar() {
    setProcessando(true);
    setTimeout(() => {
      const id = concluirCompra(forma);
      setProcessando(false);
      if (!id) return;
      // A compra acabou: o pedido abre com a lista de óticas por trás, não as etapas da compra.
      router.dismissAll();
      router.push({ pathname: '/pedidos/[id]', params: { id, novo: '1' } });
    }, 1500);
  }

  return (
    <Tela
      rodape={
        <>
          <Text style={[base.corpo, { textAlign: 'center' }]}>
            Total <Text style={base.forte}>{formatarPreco(total)}</Text>
            {forma.tipo === 'cartao' && forma.parcelas > 1
              ? ` · ${forma.parcelas}x de ${formatarPreco(parcelas[forma.parcelas - 1].valor)}`
              : ''}
          </Text>
          <Botao titulo="Confirmar pedido" onPress={pagar} carregando={processando} />
        </>
      }
    >
      <Etapas atual="Pagamento" />
      <Titulo>Revise e pague</Titulo>

      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <IlustracaoArmacao formato={armacao.formato} cor={cor.hex} largura={96} />
          <View style={{ flex: 1 }}>
            <Text style={[base.corpo, base.forte]}>
              {armacao.nome} · {cor.nome}
            </Text>
            <Text style={base.pequeno}>Lentes {nivel.nome}</Text>
            <Text style={base.pequeno}>Vendido por {otica.nome}</Text>
          </View>
        </View>
        <Separador />
        <Rotulo>Receita</Rotulo>
        <LinhaValor rotulo="OD" valor={textoOlho(receita.od)} />
        <LinhaValor rotulo="OE" valor={textoOlho(receita.oe)} />
        <Rotulo>Medidas</Rotulo>
        <LinhaValor
          rotulo={medidas.origem === 'app' ? 'DNP (medida pelo celular)' : 'DNP (informada)'}
          valor={`${formatarMm(medidas.dnpOD)} / ${formatarMm(medidas.dnpOE)}`}
        />
        <Rotulo>Entrega</Rotulo>
        <LinhaValor
          rotulo={entrega.tipo === 'retirada' ? 'Retirada na ótica' : `${FRETES[entrega.servico].nome} · CEP ${entrega.cep}`}
          valor={resumo.frete === 0 ? 'Grátis' : formatarPreco(resumo.frete)}
        />
        <Separador />
        <LinhaValor rotulo="Armação" valor={formatarPreco(armacao.preco)} />
        <LinhaValor rotulo="Lentes" valor={formatarPreco(resumo.lente)} />
        <LinhaValor rotulo="Frete" valor={resumo.frete === 0 ? 'Grátis' : formatarPreco(resumo.frete)} />
        <LinhaValor rotulo="Total" valor={formatarPreco(total)} forte />
      </Cartao>

      <Rotulo>Forma de pagamento</Rotulo>
      <Cartao selecionado={forma.tipo === 'pix'} onPress={() => setForma({ tipo: 'pix' })}>
        <Text style={base.subtitulo}>Pix</Text>
        <Text style={base.pequeno}>Aprovação na hora</Text>
      </Cartao>
      <Cartao
        selecionado={forma.tipo === 'cartao'}
        onPress={() => forma.tipo !== 'cartao' && setForma({ tipo: 'cartao', parcelas: otica.parcelasSemJuros })}
      >
        <Text style={base.subtitulo}>Cartão de crédito</Text>
        <Text style={base.pequeno}>Em até {otica.parcelasSemJuros}x sem juros</Text>
        {forma.tipo === 'cartao' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm, marginTop: espaco.xs }}>
            {parcelas.map((p) => (
              <Cartao
                key={p.parcelas}
                selecionado={forma.parcelas === p.parcelas}
                onPress={() => setForma({ tipo: 'cartao', parcelas: p.parcelas })}
                style={{ paddingVertical: espaco.sm, paddingHorizontal: espaco.md }}
              >
                <Text style={base.pequeno}>
                  {p.parcelas}x {formatarPreco(p.valor)}
                </Text>
              </Cartao>
            ))}
          </View>
        )}
      </Cartao>

      <Aviso tom="primario">
        Demonstração: nenhum pagamento é cobrado. Na versão real, o valor fica retido pela plataforma e só é
        repassado à ótica depois que você recebe os óculos. Se a ótica não aceitar o pedido, o reembolso é integral.
      </Aviso>
    </Tela>
  );
}
