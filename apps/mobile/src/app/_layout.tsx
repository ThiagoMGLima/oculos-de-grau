import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ProvedorDemo } from '@/demo/estado';
import { cores } from '@/demo/tema';

export default function Layout() {
  return (
    <SafeAreaProvider>
      <ProvedorDemo>
        <Stack
          screenOptions={{
            headerShadowVisible: false,
            headerStyle: { backgroundColor: cores.fundo },
            headerTintColor: cores.primaria,
            headerTitleStyle: { color: cores.texto, fontWeight: '600' },
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: cores.fundo },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'EyeIA' }} />
          <Stack.Screen name="otica/[id]" options={{ title: '' }} />
          <Stack.Screen name="armacao/[id]" options={{ title: '' }} />
          <Stack.Screen name="compra/receita" options={{ title: 'Sua receita' }} />
          <Stack.Screen name="compra/lentes" options={{ title: 'Lentes' }} />
          <Stack.Screen name="compra/medidas" options={{ title: 'Medidas' }} />
          <Stack.Screen name="compra/medir" options={{ title: 'Medir pelo celular', headerShown: false }} />
          <Stack.Screen name="compra/entrega" options={{ title: 'Entrega' }} />
          <Stack.Screen name="compra/pagamento" options={{ title: 'Pagamento' }} />
          <Stack.Screen name="pedidos/index" options={{ title: 'Meus pedidos' }} />
          <Stack.Screen name="pedidos/[id]" options={{ title: 'Pedido' }} />
          <Stack.Screen name="prototipo" options={{ title: 'Protótipo de medição' }} />
          <Stack.Screen name="teste" options={{ title: 'Teste de precisão', headerShown: false }} />
        </Stack>
        <StatusBar style="dark" />
      </ProvedorDemo>
    </SafeAreaProvider>
  );
}
