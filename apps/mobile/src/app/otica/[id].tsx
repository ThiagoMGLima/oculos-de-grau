import { Link, router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { IlustracaoArmacao } from '@/demo/componentes/ilustracao-armacao';
import { Botao, Cartao, EtiquetasOtica, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { armacoesDaOtica, OTICAS } from '@/demo/dados';
import { formatarPreco } from '@/demo/regras';
import { cores, espaco, raio } from '@/demo/tema';
import type { FormatoArmacao } from '@/demo/tipos';

const NOME_FORMATO: Record<FormatoArmacao, string> = {
  redondo: 'Redondo',
  retangular: 'Retangular',
  quadrado: 'Quadrado',
  gatinho: 'Gatinho',
  aviador: 'Aviador',
  hexagonal: 'Hexagonal',
};

/** Vitrine de uma ótica: só as armações dela. */
export default function VitrineDaOtica() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [filtro, setFiltro] = useState<FormatoArmacao | 'todos'>('todos');
  const otica = OTICAS.find((o) => o.id === id);

  if (!otica) {
    return (
      <Tela>
        <Titulo>Ótica não encontrada</Titulo>
        <Botao titulo="Ver todas as óticas" onPress={() => router.replace('/')} />
      </Tela>
    );
  }

  const armacoes = armacoesDaOtica(otica.id);
  const formatos = [...new Set(armacoes.map((a) => a.formato))];
  const lista = filtro === 'todos' ? armacoes : armacoes.filter((a) => a.formato === filtro);

  return (
    <Tela>
      <Stack.Screen options={{ title: otica.nome }} />

      <Cartao>
        <Titulo>{otica.nome}</Titulo>
        <Text style={base.pequeno}>{otica.endereco}</Text>
        <EtiquetasOtica otica={otica} />
      </Cartao>

      <Text style={base.subtitulo}>Escolha a armação</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco.sm }}>
        {(['todos', ...formatos] as const).map((f) => (
          <Pressable
            key={f}
            accessibilityRole="button"
            accessibilityState={{ selected: filtro === f }}
            onPress={() => setFiltro(f)}
            style={[estilos.filtro, filtro === f && estilos.filtroAtivo]}
          >
            <Text style={[estilos.filtroTexto, filtro === f && { color: '#fff' }]}>
              {f === 'todos' ? 'Todos' : NOME_FORMATO[f]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={estilos.grade}>
        {lista.map((a) => (
          <Link key={a.id} href={{ pathname: '/armacao/[id]', params: { id: a.id } }} asChild>
            <Pressable style={estilos.item}>
              <Cartao style={{ alignItems: 'center', paddingHorizontal: espaco.sm }}>
                <IlustracaoArmacao formato={a.formato} cor={a.cores[0].hex} largura={140} />
                <View style={estilos.bolinhas}>
                  {a.cores.map((c) => (
                    <View key={c.id} style={[estilos.bolinha, { backgroundColor: c.hex }]} />
                  ))}
                </View>
              </Cartao>
              <View style={{ paddingHorizontal: espaco.xs, gap: 2 }}>
                <Text style={[base.corpo, base.forte]}>{a.nome}</Text>
                <Text style={base.pequeno}>{a.linha}</Text>
                <Text style={base.corpo}>{formatarPreco(a.preco)}</Text>
              </View>
            </Pressable>
          </Link>
        ))}
      </View>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  filtro: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: raio.pill,
    backgroundColor: cores.superficie,
    borderWidth: 1,
    borderColor: cores.borda,
  },
  filtroAtivo: { backgroundColor: cores.primaria, borderColor: cores.primaria },
  filtroTexto: { color: cores.texto, fontSize: 14, fontWeight: '500' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: espaco.xl },
  item: { width: '48%', gap: espaco.sm },
  bolinhas: { flexDirection: 'row', gap: 6 },
  bolinha: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' },
});
