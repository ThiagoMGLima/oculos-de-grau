import { Link, Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { IlustracaoArmacao } from '@/demo/componentes/ilustracao-armacao';
import { Cartao, Paragrafo, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { ARMACOES, otica } from '@/demo/dados';
import { useDemo } from '@/demo/estado';
import { formatarPreco } from '@/demo/regras';
import { cores, espaco, raio } from '@/demo/tema';
import type { FormatoArmacao } from '@/demo/tipos';

const FILTROS: { id: FormatoArmacao | 'todos'; nome: string }[] = [
  { id: 'todos', nome: 'Todos' },
  { id: 'redondo', nome: 'Redondo' },
  { id: 'retangular', nome: 'Retangular' },
  { id: 'quadrado', nome: 'Quadrado' },
  { id: 'gatinho', nome: 'Gatinho' },
  { id: 'aviador', nome: 'Aviador' },
  { id: 'hexagonal', nome: 'Hexagonal' },
];

export default function Vitrine() {
  const [filtro, setFiltro] = useState<FormatoArmacao | 'todos'>('todos');
  const { pedidos } = useDemo();
  const lista = filtro === 'todos' ? ARMACOES : ARMACOES.filter((a) => a.formato === filtro);

  return (
    <Tela>
      <Stack.Screen
        options={{
          headerRight: () =>
            pedidos.length > 0 ? (
              <Pressable onPress={() => router.push('/pedidos')} style={{ paddingHorizontal: espaco.md }}>
                <Text style={{ color: cores.primaria, fontWeight: '600' }}>Pedidos ({pedidos.length})</Text>
              </Pressable>
            ) : null,
        }}
      />

      <View style={estilos.destaque}>
        <Text style={estilos.destaqueRotulo}>SEM SAIR DE CASA</Text>
        <Text style={estilos.destaqueTitulo}>Escolha a armação, envie a receita e meça pelo celular.</Text>
        <Text style={estilos.destaqueTexto}>
          Óticas parceiras de São Paulo produzem as lentes e entregam na sua casa ou você retira na loja.
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espaco.sm }}>
        {FILTROS.map((f) => (
          <Pressable
            key={f.id}
            onPress={() => setFiltro(f.id)}
            style={[estilos.filtro, filtro === f.id && estilos.filtroAtivo]}
          >
            <Text style={[estilos.filtroTexto, filtro === f.id && { color: '#fff' }]}>{f.nome}</Text>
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
                <Text style={base.pequeno}>{otica(a.oticaId).nome}</Text>
                <Text style={base.corpo}>{formatarPreco(a.preco)}</Text>
              </View>
            </Pressable>
          </Link>
        ))}
      </View>

      {lista.length === 0 && (
        <View style={{ alignItems: 'center', gap: espaco.sm }}>
          <Titulo>Nenhuma armação</Titulo>
          <Paragrafo suave>Não há armações neste formato agora.</Paragrafo>
        </View>
      )}

      <Text style={[base.pequeno, { textAlign: 'center' }]}>
        Demonstração · óticas, marcas e preços são exemplos
      </Text>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  destaque: { backgroundColor: cores.primaria, borderRadius: raio.lg, padding: espaco.xl, gap: espaco.sm },
  destaqueRotulo: { color: '#9fd3c7', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  destaqueTitulo: { color: '#fff', fontSize: 22, fontWeight: '700', letterSpacing: -0.3, lineHeight: 28 },
  destaqueTexto: { color: '#d6ebe6', fontSize: 14, lineHeight: 20 },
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
