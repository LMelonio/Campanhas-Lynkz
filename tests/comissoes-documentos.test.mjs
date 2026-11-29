// Testes do que vai no recibo, na ADP dos PJ e no Excel (public/js/lib/comissoes-documentos.js e comissoes-xlsx.js)
// e das entradas do mês no cálculo (metas do mês, realizado informado, premiações).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apurarMes, entradaContrato, PARAMETROS_PADRAO } from '../public/js/lib/comissoes.js';
import {
  pendenciasPj, errosPj, itensRecibo, recibosDoMes, linhasAdpPj, totalLinhas, modeloExcel, documentoFormatado,
  ABA_ANALISE, ABA_CAMPANHA, ABA_CONTRATO, ABA_PREMIACOES, abaBase, NF_RE,
} from '../public/js/lib/comissoes-documentos.js';
import { folhasXlsx, arquivosXlsx, letra } from '../public/js/lib/comissoes-xlsx.js';
import { crc32, montarZip } from '../public/js/lib/zip.js';

const P = { ...PARAMETROS_PADRAO, nomes_ignorados: ['TERRAZOO'] };
const ALEX = {
  id: 5, nome: 'Alex', regime: 'PJ', equipe: 'Equipe 02', pct_principal: 5, pct_farelo: 2, nomes_qlik: ['ALEX REPRESENTAÇÕES'],
  meta_faturamento: 100000, meta_positivacao: 10,
  pj_razao_social: 'Alex Representacoes', pj_documento: '26923986000165', pj_pix: '26.923.986/0001-65', pj_banco: 'Nubank',
  adp_observacao: 'Pagamento dos representantes comerciais da Lynkz do interior do Maranhão',
};
const RAYANE = { id: 3, nome: 'Rayane', regime: 'TELEVENDAS', pct_principal: 1, pct_farelo: 1, nomes_qlik: ['RAYANE CUNHA DOS ANJOS'] };
const SEM_DADOS = { id: 9, nome: 'Novo PJ', regime: 'PJ', pct_principal: 5, pct_farelo: 2, nomes_qlik: ['NOVO PJ LTDA'] };
const VENDAS = [
  { vendedor: 'ALEX REPRESENTAÇÕES', total: 118401.89, farelo: 0 },
  { vendedor: 'RAYANE CUNHA DOS ANJOS', total: 71727.48, farelo: 799.8 },
  { vendedor: 'NOVO PJ LTDA', total: 1000, farelo: 0 },
];
const REALIZADOS = new Map([[5, { faturamento: 211223.09, positivados: 37 }]]);
const MES_PJ = [{ comissionado_id: 5, mes: '2026-10', meta_faturamento: 199360.26, meta_positivacao: 40, nf_numero: '300', nf_valor: 8704.77 }];
const AJUSTES = [
  { id: 1, comissionado_id: 5, mes: '2026-10', motivo: 'Desconto de adiantamento', valor: -50 },
  { id: 2, comissionado_id: 5, mes: '2026-10', motivo: 'Removido', valor: 999, ativo: false },
];
const PREM = [
  { id: 1, comissionado_id: 3, mes: '2026-10', descricao: 'Campanha Ouro Fino', valor: 150 },
  { id: 2, comissionado_id: 5, mes: '2026-10', descricao: 'Campanha Farmina', valor: 200 },
  { id: 3, comissionado_id: 5, mes: '2026-10', descricao: 'Removida', valor: 999, ativo: false },
];
const apurar = (extra = {}) => apurarMes({ mes: '2026-10', comissionados: [ALEX, RAYANE, SEM_DADOS], parametros: P, vendas: VENDAS,
  realizados: REALIZADOS, premiacoes: PREM, mesPj: MES_PJ, ajustes: AJUSTES, ...extra });

test('contrato: meta do mês vence a do cadastro; realizado informado vence o do Qlik', () => {
  const qlik = { faturamento: 211223.09, positivados: 37 };
  assert.deepEqual(
    [entradaContrato(ALEX, null, qlik).meta_faturamento, entradaContrato(ALEX, null, qlik).meta_origem],
    [100000, 'cadastro']);
  const mes = entradaContrato(ALEX, MES_PJ[0], qlik);
  assert.deepEqual([mes.meta_faturamento, mes.meta_positivacao, mes.meta_origem, mes.informado], [199360.26, 40, 'mes', false]);
  const inf = entradaContrato(ALEX, { ...MES_PJ[0], realizado_faturamento: 190000, realizado_motivo: 'Nota fora do Qlik' }, qlik);
  assert.deepEqual([inf.realizado_faturamento, inf.positivados, inf.informado, inf.qlik_faturamento], [190000, 37, true, 211223.09]);
  assert.equal(entradaContrato({ ...ALEX, meta_faturamento: null, meta_positivacao: null }, null, qlik).meta_origem, null);
});

test('contrato (v3.5): meta do mês só de faturamento usa a positivação do cadastro', () => {
  const qlik = { faturamento: 211223.09, positivados: 37 };
  const so = { mes: '2026-10', comissionado_id: 5, meta_faturamento: 199360.26, meta_positivacao: null };
  const e = entradaContrato(ALEX, so, qlik);
  assert.deepEqual([e.meta_faturamento, e.meta_positivacao, e.meta_origem], [199360.26, ALEX.meta_positivacao, 'misto']);
  const r = apurar({ mesPj: [so] }).linhas.find(l => l.id === 5);
  assert.notEqual(r.contrato.motivo, 'Sem meta cadastrada', 'não cai em "Sem meta"');
  assert.equal(entradaContrato({ ...ALEX, meta_positivacao: null }, so, qlik).meta_origem, 'mes', 'o que existe é só do mês');
});

test('apuração do mês: premiações ativas do mês e contrato com a meta do mês', () => {
  const r = apurar();
  const a = r.linhas.find(l => l.id === 5);
  assert.equal(a.comissao_principal, 5920.09);
  assert.equal(a.contrato.meta_origem, 'mes');
  assert.equal(a.contrato_valor, 2534.68);              // 105,95% → 1,2% de 211.223,09
  assert.equal(a.premiacoes, 200);                       // a removida fica de fora
  assert.equal(a.ajustes, -50);                          // o desativado fica de fora
  assert.equal(a.valor_pagar, 8604.77);
  assert.equal(a.nf_numero, '300');
  assert.equal(a.nf_valor, 8704.77);
  assert.equal(a.nome_qlik, 'ALEX REPRESENTAÇÕES');
  assert.equal(r.linhas.find(l => l.id === 3).premiacoes, 150);
  // Premiação de outro mês não entra.
  const outro = apurar({ premiacoes: [{ ...PREM[0], mes: '2026-09' }] });
  assert.equal(outro.linhas.find(l => l.id === 3).premiacoes, 0);
});

test('recibo: comissões, contrato e cada premiação; só PJ com valor a pagar', () => {
  const r = apurar();
  const a = r.linhas.find(l => l.id === 5);
  const itens = itensRecibo(a, { contratoMes: '2026-09' });
  assert.deepEqual(itens.map(i => i.descricao), [
    'Comissão sobre a venda principal', 'Contrato de Resultado de setembro/2026 (01/09 a 30/09)', 'Premiação de campanha: Campanha Farmina',
    'Desconto: Desconto de adiantamento']);
  assert.equal(itens.reduce((s, i) => s + i.valor, 0).toFixed(2), a.valor_pagar.toFixed(2), 'itens somam o total');
  assert.deepEqual([itens[0].base, itens[0].pct, itens[0].valor], [118401.89, 5, 5920.09]);
  const recibos = recibosDoMes(r, [ALEX, RAYANE, SEM_DADOS]);
  assert.deepEqual(recibos.map(x => x.linha.nome), ['Alex', 'Novo PJ']);
  assert.equal(recibos[0].cnpj, '26.923.986/0001-65');
  assert.deepEqual(recibos[1].falta, ['razão social', 'CNPJ', 'chave PIX', 'banco']);
  assert.deepEqual(pendenciasPj(ALEX), []);
});

test('PJ (v3.6): dados de pagamento obrigatórios, CPF e CNPJ pelos dígitos verificadores', () => {
  assert.deepEqual(errosPj(ALEX), {});
  assert.deepEqual(errosPj({ ...ALEX, pj_documento: '529.982.247-25' }), {}, 'CPF válido');
  assert.deepEqual(errosPj({ ...ALEX, pj_documento: '52998224724' }), { pj_documento: 'CNPJ ou CPF inválido.' }, 'CPF com dígito errado');
  assert.deepEqual(errosPj({ ...ALEX, pj_documento: '26923986000166' }), { pj_documento: 'CNPJ ou CPF inválido.' }, 'CNPJ com dígito errado');
  assert.deepEqual(errosPj({ ...ALEX, pj_documento: '11111111111111' }), { pj_documento: 'CNPJ ou CPF inválido.' }, 'sequência repetida');
  assert.deepEqual(errosPj(SEM_DADOS), {
    pj_razao_social: 'Informe a razão social.', pj_documento: 'CNPJ ou CPF inválido.', pj_pix: 'Informe a chave PIX.', pj_banco: 'Informe o banco.',
  });
  assert.deepEqual(pendenciasPj({ ...ALEX, pj_banco: '  ' }), ['banco']);
});

test('ADP dos PJ: valor da NF vem do valor a pagar, digitados vencem os gravados, pendências do cadastro', () => {
  const r = apurar();
  const ls = linhasAdpPj(r, [ALEX, RAYANE, SEM_DADOS]);
  assert.equal(ls.length, 2);
  assert.deepEqual([ls[0].fornecedor, ls[0].cnpj, ls[0].nf, ls[0].nf_valor, ls[0].banco, ls[0].falta], ['ALEX REPRESENTACOES', '26.923.986/0001-65', '300', 8704.77, 'NUBANK', []]);
  assert.equal(ls[0].diferenca, true, 'NF de R$ 8.704,77 e valor a pagar de R$ 8.604,77');
  assert.ok(ls[0].observacao.includes('interior do Maranhão'));
  assert.deepEqual(ls[1].falta, ['número da NF', 'razão social', 'CNPJ', 'chave PIX', 'banco']);
  // v3.7.1: sem valor gravado, o valor da NF já vem com o valor a pagar; só o número se digita.
  assert.deepEqual([ls[1].nf_valor, ls[1].diferenca, ls[1].nf_gravada], [ls[1].valor, false, false]);
  assert.equal(ls[0].nf_gravada, true, 'Alex: número e valor gravados no mês');
  const digitada = linhasAdpPj(r, [ALEX, RAYANE, SEM_DADOS], { nfs: { 5: { numero: '301', valor: 8604.77 }, 9: { numero: '7', valor: 40 } } });
  assert.deepEqual(digitada.map(l => [l.nf, l.diferenca]), [['301', false], ['7', true]]);
  assert.equal(totalLinhas(ls), 8654.77);
  assert.ok(NF_RE.test('000300') && NF_RE.test('2026/18') && !NF_RE.test('18; drop') && !NF_RE.test(''));
  assert.equal(documentoFormatado('12345678901'), '123.456.789-01');
});

// ---------- Excel igual ao modelo (v3.7) ----------
// Mini avaliador das fórmulas que a planilha usa, inclusive referência estruturada de tabela
// (Tabela3[[#This Row],[Venda Farelo]], TabelaQlik[Vendedor B2B]), para conferir que o Excel
// recalcula para o mesmo valor que a tela mostra.
const colN = c => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
function planilha(d) {
  const folhas = folhasXlsx(d);
  const cels = new Map(folhas.map(f => [f.nome, new Map(f.celulas)]));
  const ultima = new Map(folhas.map(f => [f.nome, Math.max(...[...f.celulas.keys()].map(k => +k.match(/\d+$/)[0]))]));
  const tabelas = new Map();
  for (const f of folhas) for (const t of [f.tabela, ...(f.tabelas || [])].filter(Boolean)) {
    const [, c0, l0, , l1] = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(t.ref);
    tabelas.set(t.nome, { aba: f.nome, ini: +l0 + 1, fim: +l1 - (t.total ? 1 : 0),
      col: new Map(t.colunas.map((c, i) => [c.nome, letra(colN(c0) + i)])) });
  }
  const cel = (aba, ref) => cels.get(aba).get(ref.replace(/\$/g, '')) ?? null;
  const valor = (aba, ref) => { const c = cel(aba, ref); if (!c) return null; return c.f ? calcular(aba, c.f, +ref.match(/\d+$/)[0]) : c.v; };
  const intervalo = (aba, i) => {
    const m = /^\$?([A-Z]+)\$?(\d*):\$?([A-Z]+)\$?(\d*)$/.exec(i);
    const out = [];
    for (let r = m[2] ? +m[2] : 1; r <= (m[4] ? +m[4] : ultima.get(aba)); r++) out.push(valor(aba, `${m[1]}${r}`));
    return out;
  };
  const num = v => (typeof v === 'number' ? v : 0);
  function calcular(aba, f, linhaAtual) {
    const coluna = (t, nome) => { const x = tabelas.get(t); assert.ok(x?.col.has(nome), `coluna ${t}[${nome}]`); return x; };
    let e = f
      .replace(/(\w+)\[\[#This Row\],\[([^\]]+)\]\]/g, (_, t, n) => `${coluna(t, n).col.get(n)}${linhaAtual}`)
      .replace(/(\w+)\[([^[\]]+)\]/g, (_, t, n) => { const x = coluna(t, n); const c = x.col.get(n); return `'${x.aba}'!${c}${x.ini}:${c}${x.fim}`; });
    const guardados = [];
    const guardar = txt => `§${guardados.push(txt) - 1}§`;
    e = e.replace(/"[^"]*"/g, guardar)
      .replace(/'([^']+)'!(\$?[A-Z]+\$?\d*:\$?[A-Z]+\$?\d*)/g, (_, a, i) => guardar(`__R(${JSON.stringify(a)},${JSON.stringify(i)})`))
      .replace(/\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?\d+/g, i => guardar(`__R(${JSON.stringify(aba)},${JSON.stringify(i)})`))
      .replace(/(?<![A-Z_])\$?([A-Z]{1,2})\$?(\d+)(?![\d(])/g, (_, c, r) => guardar(`__V(${JSON.stringify(aba)},"${c}${r}")`))
      .replace(/(\d+(?:\.\d+)?)%/g, '($1/100)')
      .replace(/<>/g, '!=').replace(/(?<![<>!])=/g, '==');
    while (/§\d+§/.test(e)) e = e.replace(/§(\d+)§/g, (_, n) => guardados[+n]);
    const fn = {
      __R: (a, i) => intervalo(a, i), __V: (a, r) => valor(a, r),
      SUMIFS: (soma, ...pares) => soma.reduce((s, v, k) => {
        for (let j = 0; j < pares.length; j += 2) if (String(pares[j][k] ?? '').toUpperCase() !== String(pares[j + 1] ?? '').toUpperCase()) return s;
        return s + num(v);
      }, 0),
      SUBTOTAL: (_, x) => x.reduce((s, v) => s + num(v), 0), MAX: (...x) => Math.max(...x.map(num)),
      IF: (c, a, b) => (c ? a : b), AND: (...x) => x.every(Boolean), N: x => num(x), ISNUMBER: x => typeof x === 'number',
      IFERROR: (x, alt) => (Number.isFinite(x) || typeof x === 'string' ? x : alt),
      EDATE: (s, m) => { const d0 = new Date(Date.UTC(1899, 11, 30) + s * 864e5); d0.setUTCMonth(d0.getUTCMonth() + m); return (d0 - Date.UTC(1899, 11, 30)) / 864e5; },
    };
    try { return Function(...Object.keys(fn), `return (${e});`)(...Object.values(fn)); } catch (x) { throw new Error(`${f} → ${e}: ${x.message}`); }
  }
  // Toda fórmula recalcula para o valor guardado na célula (o que o Excel mostra antes de recalcular).
  function conferir() {
    let n = 0;
    for (const [aba, mapa] of cels) for (const [ref, c] of mapa) {
      if (!c.f) continue;
      const v = valor(aba, ref);
      if (typeof c.v === 'number') assert.ok(Math.abs(v - c.v) < 0.006, `${aba}!${ref}: ${c.f} = ${v}, esperado ${c.v}`);
      else assert.equal(v ?? '', c.v ?? '', `${aba}!${ref}: ${c.f}`);
      n++;
    }
    return n;
  }
  // Linha de uma pessoa pela IDENTIFICAÇÃO2 (coluna E da Análise) → { 'Venda Total': …, 'VALOR A PAGAR': … }
  const pessoa = nomeQlik => {
    for (const [t, x] of tabelas) {
      if (x.aba !== ABA_ANALISE) continue;
      for (let r = x.ini; r <= x.fim; r++) if (cel(ABA_ANALISE, `E${r}`)?.v === nomeQlik)
        return Object.fromEntries([...x.col].map(([n, c]) => [n, valor(ABA_ANALISE, `${c}${r}`)]).concat([['_tabela', t], ['_linha', r]]));
    }
    return null;
  };
  return { folhas, cels, tabelas, valor, conferir, pessoa, cel };
}

const BASE_OUT = [
  { data: '2026-09-26', cod_fornecedor: '7064', fornecedor: 'OURO FINO', segmento: 'PET', marca: 'X', cod_vendedor: '1', vendedor: 'ALEX REPRESENTAÇÕES', produto: 'A', valor: 100000 },
  { data: '2026-10-25', cod_fornecedor: '7064', fornecedor: 'OURO FINO', segmento: 'PET', marca: 'X', cod_vendedor: '1', vendedor: 'ALEX REPRESENTAÇÕES', produto: 'B', valor: 18401.89 },
  { data: '2026-10-01', cod_fornecedor: '6610', fornecedor: 'FARELO', segmento: 'AGRO', marca: 'F', cod_vendedor: '2', vendedor: 'RAYANE CUNHA DOS ANJOS', produto: 'C', valor: 799.8 },
  { data: '2026-10-01', cod_fornecedor: '7064', fornecedor: 'OURO FINO', segmento: 'PET', marca: 'X', cod_vendedor: '2', vendedor: 'RAYANE CUNHA DOS ANJOS', produto: 'D', valor: 70927.68 },
  { data: '2026-10-01', cod_fornecedor: '7064', fornecedor: 'OURO FINO', segmento: 'PET', marca: 'X', cod_vendedor: '3', vendedor: 'NOVO PJ LTDA', produto: 'E', valor: 1000 },
];

test('Excel (v3.7): as 4 abas do modelo, sem Novos Clientes; ajustes entram na Campanha mensal', () => {
  const r = apurar();
  const m = modeloExcel(r, { parametros: P, cadastro: [ALEX, RAYANE, SEM_DADOS], premiacoes: PREM, ajustes: AJUSTES, base: BASE_OUT });
  assert.deepEqual(m.abas, [ABA_CAMPANHA, ABA_CONTRATO, ABA_ANALISE, 'Base Qlik 26 - 25']);
  assert.equal(ABA_PREMIACOES, ABA_CAMPANHA);
  assert.equal(m.arquivo, 'Comissoes Lynkz - Outubro 2026.xlsx');
  assert.equal(modeloExcel({ ...r, mes: '2027-03' }, { parametros: P }).arquivo, 'Comissoes Lynkz - Marco 2027.xlsx');
  const x = planilha(m.dados);
  assert.deepEqual(x.folhas.map(f => f.nome), m.abas);
  // Campanha mensal: premiações ativas e, depois, ajustes ativos com sinal
  const camp = x.cels.get(ABA_CAMPANHA);
  const linhas = [1, 2, 3, 4, 5].map(i => [camp.get(`A${i}`)?.v, camp.get(`B${i}`)?.v, camp.get(`C${i}`)?.v]).filter(l => l[0] != null);
  assert.deepEqual(linhas, [
    ['PARTICIPANTE', 'Campanha ', 'Premiação '],
    ['RAYANE CUNHA DOS ANJOS', 'Campanha Ouro Fino', 150],
    ['ALEX REPRESENTAÇÕES', 'Campanha Farmina', 200],
    ['ALEX REPRESENTAÇÕES', 'Ajuste: Desconto de adiantamento', -50],
  ]);
  // Tabelas com os nomes do modelo; CLT e PJ com as colunas do modelo (menos "Cliente Positivado")
  assert.deepEqual([...x.tabelas.keys()], ['Tabela1', 'Tabela3', 'Tabela35', 'TabelaQlik']);
  assert.deepEqual([...x.tabelas.get('Tabela3').col.keys()], ['PERTENCIMENTO', 'IDENTIFICAÇÃO', 'NOME', 'IDENTIFICAÇÃO2', 'REGIME',
    '% PRINCIPAL', '% FARELO', 'Venda Principal', 'Venda Farelo', 'Venda Total', 'Comissão Principal', 'Comissão Farelo', 'Comissão Total',
    'Campanha mensal', 'Soma das comissões', 'Acordo minimo ', 'Valor a pagar', 'Acordo garantido até']);
  assert.deepEqual([...x.tabelas.get('Tabela35').col.keys()].slice(13), ['Campanha mensal', 'Contrato Resultado', 'VALOR A PAGAR']);
  assert.equal(x.cel(ABA_ANALISE, 'G1').v, 6610, 'código do Farelo, parâmetro único das fórmulas');
  assert.ok(x.cel(ABA_ANALISE, 'J4').f.includes('TabelaQlik[Cód. Fornecedor],$G$1'));
  assert.ok(![...x.cels.values()].some(c => [...c.values()].some(v => /Positivad/.test(v.v ?? ''))), 'sem a coluna Cliente Positivado');
});

test('Excel (v3.7): toda fórmula recalcula igual à tela; valor a pagar de cada pessoa = apuração', () => {
  const r = apurar();
  const m = modeloExcel(r, { parametros: P, cadastro: [ALEX, RAYANE, SEM_DADOS], premiacoes: PREM, ajustes: AJUSTES, base: BASE_OUT });
  const x = planilha(m.dados);
  assert.ok(x.conferir() > 30);
  for (const l of r.linhas) {
    const p = x.pessoa(l.nome_qlik);
    assert.ok(p, `linha de ${l.nome_qlik}`);
    const pagar = p['VALOR A PAGAR'] ?? p['Valor a pagar'];
    assert.ok(Math.abs(pagar - l.valor_pagar) < 0.011, `${l.nome_qlik}: Excel ${pagar} × tela ${l.valor_pagar}`);
  }
  const alex = x.pessoa('ALEX REPRESENTAÇÕES');
  assert.deepEqual([alex._tabela, alex.NOME, alex.REGIME, alex['Campanha mensal']], ['Tabela35', 'ALEX', 'PJ', 150]);
  assert.equal(x.pessoa('RAYANE CUNHA DOS ANJOS')['Venda Farelo'], 799.8);
});

test('Excel (v3.7): sem a base do Qlik (mês fechado), as vendas vão como valor e o total não muda', () => {
  const r = apurar();
  const m = modeloExcel(r, { parametros: P, cadastro: [ALEX, RAYANE, SEM_DADOS], premiacoes: PREM, ajustes: AJUSTES, base: null });
  const x = planilha(m.dados);
  x.conferir();
  const formulas = [...x.cels.values()].flatMap(c => [...c.values()]).map(c => c.f || '');
  assert.ok(!formulas.some(f => f.includes('TabelaQlik')), 'nenhuma fórmula lê a base vazia');
  // Como no modelo, as fórmulas não arredondam linha a linha: a diferença para a tela fica abaixo de 1 centavo.
  assert.ok(Math.abs(x.pessoa('ALEX REPRESENTAÇÕES')['VALOR A PAGAR'] - r.linhas.find(l => l.id === 5).valor_pagar) < 0.01);
});

test('Excel (v3.7): uma coluna por secundário, com as fórmulas da base', () => {
  const forn = [
    { id: 1, codigo: '6610', nome: 'Farelo', grupo: 'secundario', pct_clt: 1, pct_televendas: 1, pct_pj: 2, ativo: true },
    { id: 2, codigo: '7064', nome: 'Ouro Fino', grupo: 'secundario', pct_clt: 0.5, pct_televendas: 0.5, pct_pj: 3, ativo: true },
  ];
  const vendas = [
    { vendedor: 'ALEX REPRESENTAÇÕES', cod_fornecedor: '7064', fornecedor: 'OURO FINO', total: 18401.89 },
    { vendedor: 'ALEX REPRESENTAÇÕES', cod_fornecedor: '21610', fornecedor: 'DBM', total: 100000 },
    { vendedor: 'RAYANE CUNHA DOS ANJOS', cod_fornecedor: '6610', fornecedor: 'FARELO', total: 799.8 },
    { vendedor: 'RAYANE CUNHA DOS ANJOS', cod_fornecedor: '21610', fornecedor: 'DBM', total: 70927.68 },
  ];
  const r = apurar({ vendas, fornecedores: forn, excecoes: [] });
  const base = vendas.map((v, i) => ({ data: '2026-10-01', cod_fornecedor: v.cod_fornecedor, fornecedor: v.fornecedor, segmento: 'X', marca: 'X', cod_vendedor: String(i), vendedor: v.vendedor, produto: 'P', valor: v.total }));
  const m = modeloExcel(r, { parametros: P, cadastro: [ALEX, RAYANE, SEM_DADOS], premiacoes: PREM, ajustes: AJUSTES, base });
  const x = planilha(m.dados);
  assert.deepEqual([...x.tabelas.get('Tabela3').col.keys()].slice(5, 16), ['% PRINCIPAL', '% FARELO', '% OURO FINO', 'Venda Principal', 'Venda Farelo',
    'Venda Ouro Fino', 'Venda Total', 'Comissão Principal', 'Comissão Farelo', 'Comissão Ouro Fino', 'Comissão Total']);
  assert.deepEqual([x.cel(ABA_ANALISE, 'G1').v, x.cel(ABA_ANALISE, 'H1').v], [6610, 7064], 'código de cada secundário acima do % dele');
  assert.ok(x.conferir() > 30);
  const alex = x.pessoa('ALEX REPRESENTAÇÕES');
  assert.equal(alex['Venda Ouro Fino'], 18401.89);
  assert.ok(Math.abs(alex['Comissão Ouro Fino'] - 552.06) < 0.006, 'comissão Ouro Fino: 3% do PJ');
});

test('Excel e recibo (v3.6): principal em lista tem coluna e linha de Outros', () => {
  const p = { ...P, principal_modo: 'lista', pct_outros_clt: 0.2, pct_outros_televendas: 0.2, pct_outros_pj: 0.5 };
  const forn = [{ id: 1, codigo: '6610', nome: 'Farelo', grupo: 'secundario', pct_clt: 1, pct_televendas: 1, pct_pj: 2, ativo: true },
    { id: 2, codigo: '7064', nome: 'Ouro Fino', grupo: 'principal', ativo: true }];
  const vendas = [
    { vendedor: 'ALEX REPRESENTAÇÕES', cod_fornecedor: '7064', fornecedor: 'OURO FINO', total: 18401.89 },
    { vendedor: 'ALEX REPRESENTAÇÕES', cod_fornecedor: '21610', fornecedor: 'DBM', total: 1000 },
  ];
  const r = apurar({ vendas, fornecedores: forn, excecoes: [], parametros: p });
  const m = modeloExcel(r, { parametros: p, cadastro: [ALEX, RAYANE, SEM_DADOS], premiacoes: PREM, ajustes: AJUSTES, base: null });
  const x = planilha(m.dados);
  const cab = [...x.tabelas.get('Tabela35').col.keys()];
  assert.ok(cab.includes('% OUTROS') && cab.includes('Venda Outros') && cab.includes('Comissão Outros'));
  x.conferir();
  const alex = r.linhas.find(l => l.id === 5);
  const itens = itensRecibo(alex);
  assert.deepEqual(itens.find(i => i.descricao === 'Comissão sobre outros fornecedores'), { descricao: 'Comissão sobre outros fornecedores', base: 1000, pct: 0.5, valor: 5 });
});

// Lê o .xlsx gerado (zip) de volta: arquivos, CRC e conteúdo.
async function lerZip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fimCd = bytes.length - 22;
  while (dv.getUint32(fimCd, true) !== 0x06054b50) fimCd--;
  const n = dv.getUint16(fimCd + 10, true);
  let p = dv.getUint32(fimCd + 16, true);
  const out = new Map();
  for (let i = 0; i < n; i++) {
    const metodo = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true), tam = dv.getUint32(p + 20, true);
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), loc = dv.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + ln));
    const ini = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true);
    let dados = bytes.subarray(ini, ini + tam);
    if (metodo === 8) dados = new Uint8Array(await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    out.set(nome, { dados, crc });
    p += 46 + ln + le + lc;
  }
  return out;
}

test('zip e .xlsx (v3.7): CRC-32 padrão, arquivos do modelo, tabelas e XML bem formado', async () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  const r = apurar();
  const m = modeloExcel(r, { parametros: P, cadastro: [ALEX, RAYANE, SEM_DADOS], premiacoes: PREM, ajustes: AJUSTES, base: BASE_OUT });
  const zip = await lerZip(await montarZip(arquivosXlsx(m.dados)));
  for (const k of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/sharedStrings.xml', 'xl/media/image1.png',
    'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet4.xml', 'xl/tables/table1.xml', 'xl/tables/table4.xml', 'xl/comments1.xml'])
    assert.ok(zip.has(k), `falta ${k}`);
  for (const [nome, { dados, crc }] of zip) {
    assert.equal(crc32(dados), crc, `CRC de ${nome}`);
    if (/\.(xml|rels|vml)$/.test(nome)) assert.match(new TextDecoder().decode(dados), /^<\?xml|^<xml/, nome);
  }
  const wb = new TextDecoder().decode(zip.get('xl/workbook.xml').dados);
  assert.deepEqual([...wb.matchAll(/<sheet name="([^"]+)"/g)].map(x => x[1].replace(/&amp;/g, '&')), m.abas);
  assert.ok(wb.includes('fullCalcOnLoad="1"'), 'o Excel recalcula ao abrir');
  const t2 = new TextDecoder().decode(zip.get('xl/tables/table2.xml').dados);
  assert.match(t2, /name="Tabela3"[^>]*totalsRowCount="1"/);
  assert.match(t2, /<sortCondition ref="E\d+:E\d+"\/>/);
  // Sem compressão também abre (navegador sem CompressionStream)
  const cru = await lerZip(await montarZip(arquivosXlsx(m.dados), { comprimir: false }));
  assert.equal(cru.size, zip.size);
});

// ---------- outubro/2026 com as decisões de nov/2026 ----------
const ARQ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dados-privados', 'comissoes-outubro-2026.json');
test('outubro/2026: um nome por pessoa, sem bônus de cliente novo; ADP sem a Alsimar', { skip: !fs.existsSync(ARQ) && 'sem dados-privados/comissoes-outubro-2026.json' }, () => {
  const fx = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
  let id = 0;
  // Douglas fica só com D K J SANTANA (o outro nome, com −R$ 16,16, vira "novo no Qlik").
  const cad = fx.esperado.filter(e => e.regime === 'PJ' && e.nome_qlik !== 'M A F DE SOUSA').map(e => {
    const ct = fx.contrato[e.nome_qlik] || (e.nome_qlik === 'MARIA AMANDA FARIAS DE SOUSA' ? fx.contrato['M A F DE SOUSA'] : null);
    return {
      id: ++id, nome: e.nome_qlik, regime: 'PJ', pct_principal: e.pct_principal, pct_farelo: e.pct_farelo,
      // Maria Amanda tinha dois nomes em outubro; a partir de agora o Qlik traz um só.
      nomes_qlik: e.nome_qlik === 'MARIA AMANDA FARIAS DE SOUSA' ? [e.nome_qlik, 'M A F DE SOUSA'] : [e.nome_qlik],
      meta_faturamento: ct?.meta_faturamento ?? null, meta_positivacao: ct?.meta_positivacao ?? null,
      pj_razao_social: e.nome_qlik, pj_documento: '11222333000181', pj_pix: 'x', pj_banco: 'y', _ct: ct,
    };
  });
  const realizados = new Map(cad.filter(c => c._ct).map(c => [c.id, { faturamento: c._ct.realizado_faturamento, positivados: c._ct.positivados }]));
  const r = apurarMes({ mes: '2026-10', comissionados: cad, vendas: fx.vendas, realizados, parametros: { ...P, nomes_ignorados: [] } });
  const valor = n => r.linhas.find(l => l.nome === n).valor_pagar;
  assert.equal(valor('D K J SANTANA'), 15391.46 - 50);
  assert.equal(valor('ALEX REPRESENTAÇÕES'), 8504.77 - 50);
  assert.equal(valor('SELDIANA ARAUJO BARROS'), 5658.89);
  assert.ok(r.semCadastro.some(x => x.vendedor === 'DOUGLAS KRUG JOHN SANTANA'), 'o outro nome do Douglas aparece como novo no Qlik');
  const ls = linhasAdpPj(r, cad).filter(l => l.nome !== 'ALSIMAR COSTA DA SILVA');   // em outubro ficou fora; a partir de agora entra
  // ADP de outubro: R$ 56.702,72, com R$ 300,00 de bônus de cliente novo que não existe mais.
  assert.equal(totalLinhas(ls), 56402.72);
});
