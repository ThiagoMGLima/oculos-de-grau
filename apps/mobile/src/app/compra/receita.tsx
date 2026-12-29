import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import {
  Aviso,
  Botao,
  Campo,
  Cartao,
  Etapas,
  Paragrafo,
  Rotulo,
  Tela,
  Titulo,
  estilos as base,
} from '@/demo/componentes/ui';
import { useDemo } from '@/demo/estado';
import { formatarGrau, lerGrau, receitaValida } from '@/demo/regras';
import { cores, espaco, raio } from '@/demo/tema';
import type { Olho, Receita } from '@/demo/tipos';

type CamposOlho = { esferico: string; cilindrico: string; eixo: string };

const vazio: CamposOlho = { esferico: '', cilindrico: '', eixo: '' };

const paraCampos = (o: Olho): CamposOlho => ({
  esferico: formatarGrau(o.esferico),
  cilindrico: o.cilindrico ? formatarGrau(o.cilindrico) : '',
  eixo: o.cilindrico ? String(o.eixo) : '',
});

const isoParaBr = (iso: string) => iso.split('-').reverse().join('/');
const brParaIso = (br: string) => {
  const m = br.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};

/** Valores que a leitura automática "encontra" na demonstração. */
function leituraSimulada(): { od: Olho; oe: Olho; emitidaEm: string } {
  const emissao = new Date();
  emissao.setMonth(emissao.getMonth() - 3);
  return {
    od: { esferico: -225, cilindrico: -75, eixo: 180 },
    oe: { esferico: -200, cilindrico: -50, eixo: 175 },
    emitidaEm: emissao.toISOString().slice(0, 10),
  };
}

function validarOlho(c: CamposOlho): { olho: Olho | null; erro: string | null } {
  const esferico = lerGrau(c.esferico);
  const cilindrico = lerGrau(c.cilindrico);
  if (esferico === null) return { olho: null, erro: 'Esférico inválido (use passos de 0,25)' };
  if (cilindrico === null) return { olho: null, erro: 'Cilíndrico inválido (use passos de 0,25)' };
  if (cilindrico === 0) return { olho: { esferico, cilindrico: 0, eixo: 0 }, erro: null };
  const eixo = Number(c.eixo);
  if (c.eixo.trim() === '' || !Number.isInteger(eixo) || eixo < 0 || eixo > 180) {
    return { olho: null, erro: 'Com cilíndrico, informe o eixo (0 a 180)' };
  }
  return { olho: { esferico, cilindrico, eixo }, erro: null };
}

export default function TelaReceita() {
  const { compra, atualizarCompra } = useDemo();
  const existente = compra.receita;
  const [modo, setModo] = useState<'escolher' | 'lendo' | 'conferir'>(existente ? 'conferir' : 'escolher');
  const [foto, setFoto] = useState<string | null>(existente?.fotoUri ?? null);
  const [lida, setLida] = useState(existente?.lidaAutomaticamente ?? false);
  const [od, setOd] = useState<CamposOlho>(existente ? paraCampos(existente.od) : vazio);
  const [oe, setOe] = useState<CamposOlho>(existente ? paraCampos(existente.oe) : vazio);
  const [data, setData] = useState(existente ? isoParaBr(existente.emitidaEm) : '');
  const [tentou, setTentou] = useState(false);

  async function enviarFoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    setFoto(r.assets[0].uri);
    setModo('lendo');
    setTimeout(() => {
      const l = leituraSimulada();
      setOd(paraCampos(l.od));
      setOe(paraCampos(l.oe));
      setData(isoParaBr(l.emitidaEm));
      setLida(true);
      setModo('conferir');
    }, 1800);
  }

  const vOd = validarOlho(od);
  const vOe = validarOlho(oe);
  const emitidaEm = brParaIso(data);
  const erroData = !emitidaEm
    ? 'Use o formato DD/MM/AAAA'
    : !receitaValida(emitidaEm, new Date())
      ? 'A receita precisa ter menos de 12 meses'
      : null;
  const valida = !!vOd.olho && !!vOe.olho && !erroData;

  function continuar() {
    setTentou(true);
    if (!valida) return;
    const receita: Receita = { od: vOd.olho!, oe: vOe.olho!, emitidaEm, fotoUri: foto, lidaAutomaticamente: lida };
    atualizarCompra({ receita });
    router.push('/compra/lentes');
  }

  if (modo === 'escolher') {
    return (
      <Tela>
        <Etapas atual="Receita" />
        <Titulo>Envie a sua receita</Titulo>
        <Paragrafo suave>
          Tire uma foto da receita do seu oftalmologista. A gente lê os valores e você só confere. A ótica também
          recebe a foto original.
        </Paragrafo>
        <Cartao onPress={enviarFoto} style={{ alignItems: 'center', paddingVertical: espaco.xxl }}>
          <Text style={{ fontSize: 40 }}>📄</Text>
          <Text style={base.subtitulo}>Enviar foto da receita</Text>
          <Text style={base.pequeno}>Câmera ou galeria</Text>
        </Cartao>
        <Botao titulo="Prefiro digitar os valores" variante="texto" onPress={() => setModo('conferir')} />
        <Aviso tom="primario">A receita precisa ter sido emitida há menos de 12 meses.</Aviso>
      </Tela>
    );
  }

  if (modo === 'lendo') {
    return (
      <Tela>
        <Etapas atual="Receita" />
        <View style={{ alignItems: 'center', gap: espaco.lg, paddingVertical: espaco.xxl }}>
          {foto && <Image source={{ uri: foto }} style={estilos.fotoGrande} resizeMode="cover" />}
          <ActivityIndicator size="large" color={cores.primaria} />
          <Text style={base.subtitulo}>Lendo a receita…</Text>
        </View>
      </Tela>
    );
  }

  return (
    <Tela rodape={<Botao titulo="Continuar" onPress={continuar} />}>
      <Etapas atual="Receita" />
      <Titulo>{lida ? 'Confira os valores' : 'Digite os valores'}</Titulo>
      {lida && (
        <Aviso>
          Compare com a sua receita e corrija o que estiver diferente. (Nesta demonstração, a leitura automática é
          simulada.)
        </Aviso>
      )}
      {foto && (
        <View style={{ flexDirection: 'row', gap: espaco.md, alignItems: 'center' }}>
          <Image source={{ uri: foto }} style={estilos.foto} resizeMode="cover" />
          <Text style={[base.pequeno, { flex: 1 }]}>Foto enviada · a ótica vai receber esta imagem</Text>
        </View>
      )}

      {(
        [
          ['OD · olho direito', od, setOd, vOd.erro],
          ['OE · olho esquerdo', oe, setOe, vOe.erro],
        ] as const
      ).map(([rotulo, valores, mudar, erro]) => (
        <Cartao key={rotulo}>
          <Rotulo>{rotulo}</Rotulo>
          <View style={estilos.linha}>
            <Campo
              rotulo="Esférico"
              value={valores.esferico}
              onChangeText={(t) => mudar({ ...valores, esferico: t })}
              placeholder="−2,25"
              inputMode="decimal"
            />
            <Campo
              rotulo="Cilíndrico"
              value={valores.cilindrico}
              onChangeText={(t) => mudar({ ...valores, cilindrico: t })}
              placeholder="−0,75"
              inputMode="decimal"
            />
            <Campo
              rotulo="Eixo"
              value={valores.eixo}
              onChangeText={(t) => mudar({ ...valores, eixo: t })}
              placeholder="180"
              inputMode="numeric"
            />
          </View>
          {tentou && erro && <Text style={base.erro}>{erro}</Text>}
        </Cartao>
      ))}

      <Campo
        rotulo="Data da receita"
        value={data}
        onChangeText={setData}
        placeholder="DD/MM/AAAA"
        inputMode="numeric"
        erro={tentou ? erroData : null}
      />
      <Paragrafo suave>Só visão simples (longe ou perto). Lentes multifocais chegam numa próxima fase.</Paragrafo>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', gap: espaco.sm },
  foto: { width: 56, height: 72, borderRadius: raio.sm, backgroundColor: cores.borda },
  fotoGrande: { width: 160, height: 210, borderRadius: raio.md, backgroundColor: cores.borda },
});
