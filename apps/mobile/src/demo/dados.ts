/** Dados de EXEMPLO para a demonstração: óticas, armações e marcas fictícias. */
import type { Armacao, NivelLente, Otica } from './tipos';

export const OTICAS: Otica[] = [
  {
    id: 'lumen',
    nome: 'Ótica Lumen',
    bairro: 'Pinheiros',
    endereco: 'Rua dos Exemplos, 120 · Pinheiros, São Paulo',
    prazoBaseDias: 5,
    parcelasSemJuros: 6,
    freteGratisAcimaDe: 60000,
    fatorPrecoLente: 1,
  },
  {
    id: 'ponto-focal',
    nome: 'Ótica Ponto Focal',
    bairro: 'Tatuapé',
    endereco: 'Av. Modelo, 845 · Tatuapé, São Paulo',
    prazoBaseDias: 4,
    parcelasSemJuros: 10,
    freteGratisAcimaDe: null,
    fatorPrecoLente: 0.92,
  },
  {
    id: 'iris',
    nome: 'Ótica Íris & Cia',
    bairro: 'Moema',
    endereco: 'Alameda Fictícia, 33 · Moema, São Paulo',
    prazoBaseDias: 6,
    parcelasSemJuros: 8,
    freteGratisAcimaDe: 80000,
    fatorPrecoLente: 1.1,
  },
];

const PRETO = { id: 'preto', nome: 'Preto', hex: '#1d1d1f' };
const TARTARUGA = { id: 'tartaruga', nome: 'Tartaruga', hex: '#7a4a24' };
const DOURADO = { id: 'dourado', nome: 'Dourado', hex: '#b8923a' };
const PRATA = { id: 'prata', nome: 'Prata', hex: '#9aa0a6' };
const CRISTAL = { id: 'cristal', nome: 'Cristal', hex: '#c9d3dc' };
const VINHO = { id: 'vinho', nome: 'Vinho', hex: '#7b2338' };
const AZUL = { id: 'azul', nome: 'Azul-marinho', hex: '#1f3a68' };
const VERDE = { id: 'verde', nome: 'Verde-oliva', hex: '#5b6b3a' };

export const ARMACOES: Armacao[] = [
  {
    id: 'aurora-redondo',
    nome: 'Aurora',
    linha: 'Linha Clássica',
    formato: 'redondo',
    material: 'Acetato',
    tamanho: { lente: 49, ponte: 21, haste: 145 },
    cores: [TARTARUGA, PRETO, CRISTAL],
    preco: 32900,
    oticaId: 'lumen',
    descricao: 'Redonda e leve, com aro de acetato polido. Combina com rostos quadrados e retangulares.',
  },
  {
    id: 'trama-retangular',
    nome: 'Trama',
    linha: 'Linha Urbana',
    formato: 'retangular',
    material: 'Acetato',
    tamanho: { lente: 54, ponte: 17, haste: 145 },
    cores: [PRETO, AZUL, TARTARUGA],
    preco: 27900,
    oticaId: 'ponto-focal',
    descricao: 'Retangular de linhas retas, ótima para o dia a dia e para graus mais altos.',
  },
  {
    id: 'lis-gatinho',
    nome: 'Lis',
    linha: 'Linha Clássica',
    formato: 'gatinho',
    material: 'Acetato',
    tamanho: { lente: 52, ponte: 18, haste: 140 },
    cores: [VINHO, TARTARUGA, PRETO],
    preco: 35900,
    oticaId: 'iris',
    descricao: 'Formato gatinho com cantos elevados, que levantam o olhar.',
  },
  {
    id: 'rota-aviador',
    nome: 'Rota',
    linha: 'Linha Metal',
    formato: 'aviador',
    material: 'Metal',
    tamanho: { lente: 55, ponte: 16, haste: 145 },
    cores: [DOURADO, PRATA, PRETO],
    preco: 38900,
    oticaId: 'lumen',
    descricao: 'Aviador em metal fino, com plaquetas ajustáveis para mais conforto no nariz.',
  },
  {
    id: 'bloco-quadrado',
    nome: 'Bloco',
    linha: 'Linha Urbana',
    formato: 'quadrado',
    material: 'Acetato',
    tamanho: { lente: 51, ponte: 20, haste: 145 },
    cores: [PRETO, VERDE, CRISTAL],
    preco: 29900,
    oticaId: 'ponto-focal',
    descricao: 'Quadrada e marcante, de aro grosso. Fica bem em rostos redondos e ovais.',
  },
  {
    id: 'prisma-hexagonal',
    nome: 'Prisma',
    linha: 'Linha Metal',
    formato: 'hexagonal',
    material: 'Titânio',
    tamanho: { lente: 50, ponte: 20, haste: 140 },
    cores: [DOURADO, PRATA],
    preco: 45900,
    oticaId: 'iris',
    descricao: 'Hexagonal em titânio, muito leve e resistente. Não dá alergia.',
  },
  {
    id: 'brisa-redondo',
    nome: 'Brisa',
    linha: 'Linha Metal',
    formato: 'redondo',
    material: 'Metal',
    tamanho: { lente: 48, ponte: 20, haste: 140 },
    cores: [PRATA, DOURADO],
    preco: 24900,
    oticaId: 'ponto-focal',
    descricao: 'Redonda em metal fino, discreta e leve. Bom custo-benefício.',
  },
  {
    id: 'norte-retangular',
    nome: 'Norte',
    linha: 'Linha Clássica',
    formato: 'retangular',
    material: 'Acetato',
    tamanho: { lente: 53, ponte: 18, haste: 145 },
    cores: [TARTARUGA, AZUL],
    preco: 31900,
    oticaId: 'lumen',
    descricao: 'Retangular com cantos suaves, um clássico que combina com quase todo rosto.',
  },
];

/** Cardápio padronizado pela plataforma; cada ótica aplica o seu preço. */
export const NIVEIS_LENTE: NivelLente[] = [
  {
    id: 'essencial',
    nome: 'Essencial',
    resumo: 'Visão nítida com antirreflexo',
    itens: ['Lente de resina 1.50', 'Antirreflexo', 'Proteção UV'],
    precoBase: [19000, 29000, null],
    diasExtras: 0,
  },
  {
    id: 'conforto',
    nome: 'Conforto',
    resumo: 'Para quem passa o dia nas telas',
    itens: ['Lente 1.56 mais fina', 'Antirreflexo premium (fácil de limpar)', 'Filtro de luz azul', 'Proteção UV'],
    precoBase: [34000, 44000, 59000],
    diasExtras: 1,
  },
  {
    id: 'fina',
    nome: 'Ultrafina',
    resumo: 'A mais fina e leve, ideal para graus altos',
    itens: ['Lente 1.67 ultrafina', 'Antirreflexo premium', 'Filtro de luz azul', 'Proteção UV'],
    precoBase: [52000, 62000, 78000],
    diasExtras: 3,
  },
];

export const otica = (id: string) => OTICAS.find((o) => o.id === id)!;
export const armacoesDaOtica = (oticaId: string) => ARMACOES.filter((a) => a.oticaId === oticaId);
export const armacao = (id: string) => ARMACOES.find((a) => a.id === id);
export const nivelLente = (id: string) => NIVEIS_LENTE.find((n) => n.id === id);
