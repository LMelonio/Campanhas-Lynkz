// ============================================================
//  EXCEL DAS COMISSÕES — monta o .xlsx igual ao modelo "Comissões Lynkz - Novembro 2026.xlsx".
//  Mesmas abas, tabelas do Excel (Tabela1, Tabela3, Tabela35, TabelaQlik), fórmulas com referência
//  estruturada, estilos (styles.xml do próprio modelo), larguras, logotipo e comentários.
//  Puro: recebe o que modeloExcel() (lib/comissoes-documentos.js) decide e devolve os arquivos do pacote.
//  celulasXlsx() devolve as células por aba (para os testes); arquivosXlsx() devolve o pacote para o zip.
// ============================================================
import { ESTILOS, TEMA, LOGO_PNG_BASE64, DESENHO_CONTRATO, DESENHO_ANALISE } from './comissoes-xlsx-pecas.js';

export const ABA_CAMPANHA = 'Campanha mensal';
export const ABA_CONTRATO = 'Contrato de Resultado - Mês';
export const ABA_ANALISE = 'Análise de comissões';
export const abaBase = diaCorte => `Base Qlik ${Number(diaCorte) + 1} - ${Number(diaCorte)}`;

// ---------- utilidades ----------
export const letra = n => { let r = ''; for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) r = String.fromCharCode(65 + ((x - 1) % 26)) + r; return r; };
const xml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // caracteres de controle não são aceitos no XML do Excel
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const ref = aba => `'${aba.replace(/'/g, "''")}'`;
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const serial = civil => {
  const [a, m, d] = String(civil).slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return null;
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5);
};
const linha = (T, col) => `${T}[[#This Row],[${col}]]`;
const QLIK = 'TabelaQlik[Receita (- dev.)],TabelaQlik[Vendedor B2B]';

// Estilos (cellXfs do styles.xml do modelo). Nomes pelo papel da célula.
const S = {
  camp_cab: 14, camp_cab_valor: 54, camp_txt: 4, camp_valor: 53,
  ct_regra2: 44, ct_cab_nome: 22, ct_cab: 28, ct_cab2: 29, ct_cab_pct2: 30, ct_cab_conf: 45,
  ct_nome: 21, ct_premio: 43, ct_meta: 74, ct_real: 43, ct_pct: 52, ct_meta_pos: 51, ct_real_pos: 42, ct_pct_pos: 75, ct_pct_pos2: 76, ct_conf: 46,
  ct_esc_cab: 19, ct_esc_pct: 20, ct_esc_c: 87, ct_esc_f: 88,
  box_e: 18, box_m: 15, box_meio: 24, box_d: 16, box_be: 23, box_bm: 25, box_bmeio: 26, box_bd: 27,
  an_rotulo_param: 56, an_param: 62, an_titulo: 103, an_titulo_m: 104, an_titulo_d: 105,
  cab_pert: 8, cab: 9, cab_reg: 10, cab_moeda: 64, cab_soma: 66, cab_pagar: 97, cab_ate: 99,
  d_pert: 3, d_ident: 4, d_nome: 5, d_reg: 4, d_pct: 11, d_moeda: 65, d_moeda_n: 6, d_moeda_pj: 67, d_farelo_pj: 68, d_contrato: 69,
  d_soma: 86, d_acordo: 90, d_ate: 98,
  t_rot: 57, t_c: 58, t_f: 59, t_pct: 60, t_v: 81, t_vn: 82, t_soma: 79, t_acordo: 89, t_ate: 96,
  tp_c: 77, tp_pct_fim: 61, tp_v: 78, tp_contrato: 80,
  ac_titulo: 91, ac_txt: 2, ac_inicio: 92, ac_meses: 93, ac_fim: 94, ac_nota: 95,
  b_cab_data: 39, b_cab: 38, b_cab_valor: 41, b_data: 72, b_txt: 71, b_valor: 73,
};

// ---------- folha (células por aba) ----------
class Folha {
  constructor(nome) { this.nome = nome; this.celulas = new Map(); this.alturas = new Map(); }
  // c: { v?, f?, s?, t? }  v: número | texto | null
  set(refCel, c) { this.celulas.set(refCel, c); return this; }
  txt(refCel, v, s) { return this.set(refCel, { v: v == null ? null : String(v), s }); }
  n(refCel, v, s, f) { return this.set(refCel, { v: num(v), s, f }); }
  vazia(refCel, s) { return this.set(refCel, { v: null, s }); }
  altura(r, ht, custom = false) { this.alturas.set(r, { ht, custom }); }
}

// ---------- Campanha mensal ----------
function abaCampanha(d) {
  const f = new Folha(ABA_CAMPANHA);
  f.txt('A1', 'PARTICIPANTE', S.camp_cab).txt('B1', 'Campanha ', S.camp_cab).txt('C1', 'Premiação ', S.camp_cab_valor);
  f.altura(1, 15.6);
  d.campanha.forEach((x, i) => {
    const r = i + 2;
    f.txt(`A${r}`, x.participante, S.camp_txt).txt(`B${r}`, x.campanha, S.camp_txt).n(`C${r}`, x.valor, S.camp_valor);
    f.altura(r, 15.6);
  });
  f.cols = [[1, 1, 38.33203125], [2, 2, 31.77734375], [3, 3, 15.6640625, 36], [4, 4, 13.33203125], [7, 7, 35.109375]];
  f.vista = '<sheetView zoomScale="90" zoomScaleNormal="90" workbookViewId="0"><selection activeCell="A2" sqref="A2"/></sheetView>';
  return f;
}

// ---------- Contrato de Resultado - Mês ----------
function abaContrato(d) {
  const c = d.contrato;
  const f = new Folha(ABA_CONTRATO);
  const g = n => `${String(n).replace('.', ',') === String(n) ? n : n}%`;
  f.txt('A1', 'REGRA DE GATILHO PARA PREMIAÇÃO, ALCANÇAR A META DE POSITIVAÇÃO.');
  f.txt('A2', `REGRA DE GATILHO PARA PREMIAÇÃO, ATINGIMENTO A PATIR ${c.gatilhoPos}% DE POSITIVAÇÃO.`, S.ct_regra2);
  const cab = [['A', 'PARTICIPANTE', S.ct_cab_nome], ['B', 'PREMIAÇÃO', S.ct_cab], ['C', 'META FAT.', S.ct_cab], ['D', 'REALIZADO FAT.', S.ct_cab],
    ['E', ' %', S.ct_cab2], ['F', 'META POSITIVAÇÃO', S.ct_cab2], ['G', 'REALIZADO POSITIVAÇÃO', S.ct_cab2], ['H', ' %', S.ct_cab_pct2]];
  cab.forEach(([col, v, s]) => f.txt(`${col}4`, v, s));
  f.txt('J4', 'CONFERÊNCIA FAT. (Base Qlik)', S.ct_cab_conf).txt('K4', 'DIF. vs REALIZADO', S.ct_cab_conf);
  f.altura(4, 31.2);
  const linhas = c.linhas.length ? c.linhas : [null];
  const pctF = p => `${String(p).replace(',', '.')}%`;
  linhas.forEach((x, i) => {
    const r = 5 + i;
    f.altura(r, 15.6);
    if (!x) { ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach(col => f.vazia(`${col}${r}`, col === 'A' ? S.ct_nome : S.ct_real)); return; }
    f.txt(`A${r}`, x.participante, S.ct_nome);
    const premioF = `IF(AND(N(H${r})>=${pctF(c.gatilhoPos)},N(E${r})>=${pctF(c.gatilhoFat)}),D${r}*IF(E${r}>${pctF(c.limite)},${pctF(c.pct2)},${pctF(c.pct1)}),"Sem Premiação")`;
    f.set(`B${r}`, { v: x.premio, f: premioF, s: S.ct_premio });
    f.n(`C${r}`, x.meta_fat, S.ct_meta).n(`D${r}`, x.real_fat, S.ct_real);
    f.set(`E${r}`, { v: num(x.pct_fat) ?? '', f: `IFERROR(D${r}/C${r},"")`, s: S.ct_pct });
    f.n(`F${r}`, x.meta_pos, S.ct_meta_pos).n(`G${r}`, x.real_pos, S.ct_real_pos);
    f.set(`H${r}`, { v: num(x.pct_pos) ?? '', f: `IFERROR(G${r}/F${r},"")`, s: i % 2 ? S.ct_pct_pos2 : S.ct_pct_pos });
    // Sem a base (mês fechado ou Qlik fora do ar) a conferência vai como valor: a fórmula daria zero.
    f.set(`J${r}`, d.base?.length ? { v: num(x.conferencia), f: `SUMIFS(${QLIK},$A${r})`, s: S.ct_conf } : { v: num(x.conferencia), s: S.ct_conf });
    f.set(`K${r}`, { v: num(x.conferencia) != null && num(x.real_fat) != null ? x.conferencia - x.real_fat : null, f: `J${r}-D${r}`, s: S.ct_conf });
  });
  const fimTab = 4 + linhas.length;
  // Formato escalonado: igual ao modelo (decisão de 29/11/2026: fica como referência).
  const e = fimTab + 2;
  f.txt(`A${e}`, 'Formato escalonado').txt(`B${e}`, 'Comissão', S.ct_esc_cab).vazia(`C${e}`, S.ct_esc_c).vazia(`E${e}`, S.ct_esc_c).vazia(`F${e}`, S.ct_esc_f);
  [['80 a 90% ', 0.005], ['90,1 a 95%', 0.008], ['95,1 a 105%', 0.01], ['acima de 105,1', 0.012]].forEach(([rot, v], i) => {
    const r = e + 1 + i;
    f.txt(`A${r}`, rot).n(`B${r}`, v, S.ct_esc_pct).vazia(`C${r}`, S.ct_esc_pct);
  });
  // Moldura do logotipo (I3:Q18 no modelo), estendida se a tabela passar da linha 18.
  const fimBox = Math.max(18, e + 4);
  for (let r = 3; r <= fimBox; r++) {
    const ult = r === fimBox;
    if (!f.celulas.has(`I${r}`)) f.vazia(`I${r}`, ult ? S.box_be : S.box_e);
    for (const col of ['J', 'K', 'L', 'N', 'O', 'P']) if (!f.celulas.has(`${col}${r}`)) f.vazia(`${col}${r}`, ult ? S.box_bm : S.box_m);
    f.vazia(`M${r}`, ult ? S.box_bmeio : S.box_meio);
    f.vazia(`Q${r}`, ult ? S.box_bd : S.box_d);
  }
  f.altura(3, 15, false); f.thickBot = 3;
  f.cols = [[1, 1, 38.33203125], [2, 2, 18], [3, 3, 16.6640625], [4, 4, 16], [5, 5, 19.109375], [6, 6, 14.6640625], [7, 7, 15.109375],
    [8, 8, 8.88671875], [9, 9, 29.5546875], [10, 10, 11.6640625, null, true], [11, 11, 11.88671875, null, true], [12, 12, 10.109375],
    [13, 13, 5.5546875], [14, 14, 9.5546875], [15, 15, 13.21875], [16, 16, 11.6640625], [17, 17, 4.44140625]];
  f.formato = '<sheetFormatPr defaultColWidth="8.77734375" defaultRowHeight="14.4"/>';
  f.vista = '<sheetView showGridLines="0" zoomScale="90" zoomScaleNormal="90" workbookViewId="0"><selection activeCell="A5" sqref="A5"/></sheetView>';
  f.pagina = '<pageSetup paperSize="9" orientation="portrait"/>';
  f.tabela = { nome: 'Tabela1', ref: `A4:G${fimTab}`, estilo: 'TableStyleDark10', ordenarPor: 'A',
    colunas: ['PARTICIPANTE', 'PREMIAÇÃO', 'META FAT.', 'REALIZADO FAT.', ' %', 'META POSITIVAÇÃO', 'REALIZADO POSITIVAÇÃO'].map(n => ({ nome: n })) };
  f.desenho = { xml: DESENHO_CONTRATO.replace('{{COL}}', '8') };
  f.linhaContrato = { de: 5, ate: fimTab };
  return f;
}

// ---------- Análise de comissões ----------
// Colunas da tabela, na ordem do modelo. Com só o Farelo de secundário, fica igual ao modelo:
// B PERTENCIMENTO · C IDENTIFICAÇÃO · D NOME · E IDENTIFICAÇÃO2 · F REGIME · G % PRINCIPAL · H % FARELO · I Venda Principal
// J Venda Farelo · K Venda Total · L Comissão Principal · M Comissão Farelo · N Comissão Total · O Campanha mensal · …
function colunasAnalise(d, pj) {
  const secs = d.secundarios;
  const cols = [
    { k: 'pert', nome: 'PERTENCIMENTO', cab: S.cab_pert, s: S.d_pert },
    { k: 'ident', nome: 'IDENTIFICAÇÃO', cab: S.cab, s: S.d_ident },
    { k: 'nome', nome: 'NOME', cab: S.cab, s: S.d_nome },
    { k: 'qlik', nome: 'IDENTIFICAÇÃO2', cab: S.cab, s: S.d_nome },
    { k: 'regime', nome: 'REGIME', cab: S.cab_reg, s: S.d_reg },
    { k: 'pctP', nome: '% PRINCIPAL', cab: S.cab_reg, s: S.d_pct, pct: true },
    ...secs.map((x, i) => ({ k: `pctS${i}`, nome: `% ${x.nome.toUpperCase()}`, cab: S.cab_reg, s: S.d_pct, pct: true })),
    ...(d.comOutros ? [{ k: 'pctO', nome: '% OUTROS', cab: S.cab_reg, s: S.d_pct, pct: true }] : []),
    { k: 'vP', nome: 'Venda Principal', cab: S.cab_moeda, s: S.d_moeda, soma: true },
    ...secs.map((x, i) => ({ k: `vS${i}`, nome: `Venda ${x.nome}`, cab: S.cab_moeda, s: pj && i === 0 ? S.d_farelo_pj : S.d_moeda, soma: true })),
    ...(d.comOutros ? [{ k: 'vO', nome: 'Venda Outros', cab: S.cab_moeda, s: S.d_moeda, soma: true }] : []),
    { k: 'vT', nome: 'Venda Total', cab: S.cab_moeda, s: S.d_moeda_n, soma: true, totalN: true },
    { k: 'cP', nome: 'Comissão Principal', cab: S.cab_moeda, s: pj ? S.d_moeda_n : S.d_moeda, soma: true },
    ...secs.map((x, i) => ({ k: `cS${i}`, nome: `Comissão ${x.nome}`, cab: S.cab_moeda, s: pj ? S.d_moeda_pj : S.d_moeda, soma: true })),
    ...(d.comOutros ? [{ k: 'cO', nome: 'Comissão Outros', cab: S.cab_moeda, s: pj ? S.d_moeda_pj : S.d_moeda, soma: true }] : []),
    { k: 'cT', nome: 'Comissão Total', cab: S.cab_moeda, s: pj ? S.d_moeda_pj : S.d_moeda_n, soma: true, totalN: true },
    { k: 'camp', nome: 'Campanha mensal', cab: S.cab_moeda, s: pj ? S.d_moeda_pj : S.d_moeda_n, soma: true, totalN: true },
    ...(pj
      ? [{ k: 'contrato', nome: 'Contrato Resultado', cab: S.cab_moeda, s: S.d_contrato, soma: true },
        { k: 'pagar', nome: 'VALOR A PAGAR', cab: S.cab_soma, s: S.d_soma, soma: true }]
      : [{ k: 'soma', nome: 'Soma das comissões', cab: S.cab_soma, s: S.d_soma, soma: true },
        { k: 'acordo', nome: 'Acordo minimo ', cab: S.cab_soma, s: S.d_acordo },
        { k: 'pagar', nome: 'Valor a pagar', cab: S.cab_pagar, s: S.d_soma, soma: true },
        { k: 'ate', nome: 'Acordo garantido até', cab: S.cab_ate, s: S.d_ate }]),
  ];
  cols.forEach((c, i) => { c.col = letra(2 + i); });
  return cols;
}

function abaAnalise(d, contrato) {
  const f = new Folha(ABA_ANALISE);
  const secs = d.secundarios;
  const colsClt = colunasAnalise(d, false);
  const colsPj = colunasAnalise(d, true);
  const L = cols => Object.fromEntries(cols.map(c => [c.k, c.col]));
  const lc = L(colsClt);
  // Linha 1: código de cada secundário (G1 = Farelo, como no modelo; os outros seguem em H1, I1…).
  f.txt('B1', secs.length === 1 && secs[0].nome === 'Farelo'
    ? 'Cód. Fornecedor FARELO (parâmetro único da planilha):'
    : 'Cód. Fornecedor dos secundários (Farelo e os demais, na ordem das colunas):', S.an_rotulo_param);
  const celCod = secs.map((x, i) => `$${letra(7 + i)}$1`);
  secs.forEach((x, i) => f.n(`${letra(7 + i)}1`, Number(x.codigo), S.an_param));
  f.altura(1, 14.4);
  f.txt('E2', 'COMISSÃO DE VENDAS CLT', S.an_titulo);
  ['F', 'G', 'H'].forEach(c => f.vazia(`${c}2`, S.an_titulo_m)); f.vazia('I2', S.an_titulo_d);
  f.altura(2, 42, true);
  f.merges = ['E2:I2'];

  const tabelas = [];
  let r0 = 3;
  let fimAcordo = null;
  const blocos = [];
  for (const [pj, cols, linhas, T] of [[false, colsClt, d.clt, 'Tabela3'], [true, colsPj, d.pj, 'Tabela35']]) {
    const l = L(cols);
    const cab = r0;
    cols.forEach(c => f.txt(`${c.col}${cab}`, c.nome, c.cab));
    f.altura(cab, 36);
    const ls = linhas.length ? linhas : [null];
    ls.forEach((x, i) => {
      const r = cab + 1 + i;
      f.altura(r, 15.6);
      if (!x) { cols.forEach(c => f.vazia(`${c.col}${r}`, c.s)); return; }
      const formula = {
        vP: d.principalLista ? null
          : `SUMIFS(${QLIK},${linha(T, 'IDENTIFICAÇÃO2')})${secs.map(s => `-${linha(T, `Venda ${s.nome}`)}`).join('')}`,
        vT: [`Venda Principal`, ...secs.map(s => `Venda ${s.nome}`), ...(d.comOutros ? ['Venda Outros'] : [])].map(n => linha(T, n)).join('+'),
        cP: `${linha(T, 'Venda Principal')}*${linha(T, '% PRINCIPAL')}`,
        cO: `${linha(T, 'Venda Outros')}*${linha(T, '% OUTROS')}`,
        cT: [`Comissão Principal`, ...secs.map(s => `Comissão ${s.nome}`), ...(d.comOutros ? ['Comissão Outros'] : [])].map(n => linha(T, n)).join('+'),
        camp: `SUMIFS(${ref(ABA_CAMPANHA)}!$C:$C,${ref(ABA_CAMPANHA)}!$A:$A,${linha(T, 'IDENTIFICAÇÃO2')})`,
        contrato: `SUMIFS(${ref(ABA_CONTRATO)}!$B$${contrato.de}:$B$${contrato.ate},${ref(ABA_CONTRATO)}!$A$${contrato.de}:$A$${contrato.ate},${linha(T, 'IDENTIFICAÇÃO2')})`,
        soma: `${linha(T, 'Comissão Total')}+${linha(T, 'Campanha mensal')}`,
        pagar: pj ? `${linha(T, 'Comissão Total')}+${linha(T, 'Campanha mensal')}+${linha(T, 'Contrato Resultado')}`
          : `IF(ISNUMBER(${l.acordo}${r}),MAX(${l.soma}${r},${l.acordo}${r}),${l.soma}${r})`,
        ate: `IF(ISNUMBER(${l.acordo}${r}),$D$@FIM@,"")`,
      };
      secs.forEach((s, i) => {
        formula[`vS${i}`] = `SUMIFS(${QLIK},${linha(T, 'IDENTIFICAÇÃO2')},TabelaQlik[Cód. Fornecedor],${celCod[i]})`;
        formula[`cS${i}`] = `${linha(T, `Venda ${s.nome}`)}*${linha(T, `% ${s.nome.toUpperCase()}`)}`;
      });
      // Sem a base, as vendas vão como valor: SUMIFS numa TabelaQlik vazia zeraria tudo ao abrir.
      if (!d.base?.length) { delete formula.vP; secs.forEach((_, i) => delete formula[`vS${i}`]); }
      for (const c of cols) {
        const v = x[c.k];
        const cel = `${c.col}${r}`;
        if (c.k === 'acordo') { if (num(v) != null) f.n(cel, v, c.s); else f.txt(cel, 'Sem acordo', c.s); continue; }
        if (c.k === 'ate') { f.set(cel, { v: num(v), f: formula.ate, s: c.s, fim: true }); continue; }
        if (c.pct || ['vO'].includes(c.k) || ((c.k === 'vP' || c.k.startsWith('vS')) && !formula[c.k])) { f.n(cel, v, c.s); continue; }
        if (formula[c.k]) { f.set(cel, { v: num(v) ?? 0, f: formula[c.k], s: c.s }); continue; }
        if (v == null || v === '') f.vazia(cel, c.s); else f.txt(cel, v, c.s);
      }
    });
    const ini = cab + 1;
    const fim = cab + ls.length;
    const tot = fim + 1;
    // Linha de total
    cols.forEach((c, i) => {
      const cel = `${c.col}${tot}`;
      if (c.k === 'pert') { f.txt(cel, 'TOTAL', S.t_rot); return; }
      if (c.soma) {
        const s = pj ? (c.k === 'contrato' ? S.tp_contrato : ['vP', 'vT', 'cP'].includes(c.k) || c.k.startsWith('vS') || c.k === 'vO' ? S.tp_v : S.t_soma)
          : (c.k === 'soma' || c.k === 'pagar' ? S.t_soma : c.totalN ? S.t_vn : S.t_v);
        f.set(cel, { v: linhas.reduce((a, x) => a + (num(x?.[c.k]) || 0), 0), f: `SUBTOTAL(109,${c.col}${ini}:${c.col}${fim})`, s });
        return;
      }
      const ultimoPct = !cols[i + 1]?.pct && c.pct;
      const s = pj ? (ultimoPct ? S.tp_pct_fim : S.tp_c)
        : c.k === 'acordo' ? S.t_acordo : c.k === 'ate' ? S.t_ate : c.pct ? S.t_pct : c.k === 'regime' ? S.t_f : S.t_c;
      f.vazia(cel, s);
    });
    f.altura(tot, pj ? 15.6 : 24, !pj);
    tabelas.push({ nome: T, ref: `B${cab}:${cols.at(-1).col}${tot}`, estilo: 'TableStyleMedium17', total: true, ordenarPor: 'E',
      colunas: cols.map(c => ({ nome: c.nome, rotuloTotal: c.k === 'pert' ? 'TOTAL' : null,
        formulaTotal: c.soma ? `SUBTOTAL(109,${c.col}${ini}:${c.col}${fim})` : null })) });
    blocos.push({ pj, ini, fim });
    r0 = tot + 3;
  }
  // Acordos mínimos: vigência garantida
  const a = r0;
  fimAcordo = a + 3;
  f.txt(`B${a}`, 'ACORDOS MÍNIMOS — VIGÊNCIA GARANTIDA', S.ac_titulo); f.altura(a, 15.6);
  f.txt(`B${a + 1}`, 'Início da vigência:', S.ac_txt).n(`D${a + 1}`, d.acordos ? serial(d.acordos.inicio) : null, S.ac_inicio);
  f.txt(`B${a + 2}`, 'Prazo garantido (meses):', S.ac_txt).n(`D${a + 2}`, d.acordos ? d.acordos.meses : null, S.ac_meses);
  f.txt(`B${a + 3}`, 'Fim da vigência:', S.ac_txt).set(`D${a + 3}`, d.acordos
    ? { v: serial(d.acordos.fim), f: `EDATE(D${a + 1},D${a + 2})-1`, s: S.ac_fim }
    : { v: null, s: S.ac_fim });   // sem acordo no mês: a fórmula daria uma data negativa (########)
  f.txt(`B${a + 4}`, `Os valores da coluna "Acordo minimo" (${lc.acordo}) são garantidos aos vendedores CLT durante o prazo acima, conforme acordo entre vendedores e gestão. Dentro da vigência paga-se o maior valor entre a comissão apurada e o acordo mínimo. Após o fim da vigência, o acordo deve ser revisado ou encerrado.`, S.ac_nota);
  for (const [k, c] of f.celulas) if (c.fim) { c.f = c.f.replace('@FIM@', String(fimAcordo)); delete c.fim; }

  const largura = { pert: 31.88671875, ident: 23.88671875, nome: 18.109375, qlik: 38.109375, regime: 14.33203125, pctP: 19.5546875,
    vP: 18.21875, vT: 21.21875, cP: 21.33203125, cT: 15, camp: 17.21875, soma: 17.77734375, acordo: 15.77734375, pagar: 14.6640625, ate: 16.6640625 };
  f.cols = [[1, 1, 8.109375, 2]];
  colsClt.forEach((c, i) => {
    const w = largura[c.k] ?? (c.k.startsWith('pct') ? 19.5546875 : c.k.startsWith('v') ? 20.109375 : 18.44140625);
    const estilo = i < 7 ? 2 : c.k === 'vP' ? 63 : ['acordo', 'ate', 'pagar'].includes(c.k) && c.k !== 'acordo' ? 2 : 70;
    f.cols.push([2 + i, 2 + i, w, estilo]);
  });
  const ultimaCol = 2 + colsClt.length;
  f.cols.push([ultimaCol, 16384, 60.6640625, 2]);
  f.formato = '<sheetFormatPr defaultColWidth="60.6640625" defaultRowHeight="13.8"/>';
  f.vista = '<sheetView showGridLines="0" tabSelected="1" zoomScale="70" zoomScaleNormal="70" workbookViewId="0"><selection activeCell="E4" sqref="E4"/></sheetView>';
  f.corAba = 'FF00B050';
  f.pagina = '<printOptions horizontalCentered="1"/><pageMargins left="0" right="0" top="0.75138888888888899" bottom="0" header="0.29861111111111099" footer="0.29861111111111099"/><pageSetup paperSize="9" orientation="landscape"/>';
  f.tabelas = tabelas;
  f.desenho = { xml: DESENHO_ANALISE.replace('{{COL}}', String(ultimaCol - 1)) };
  f.notas = [
    { cel: 'G1', texto: 'Parâmetro de entrada. Todas as fórmulas de Venda Farelo apontam para esta célula. Trocando o código aqui, as três tabelas se ajustam sozinhas.' },
    { cel: `${lc.acordo}3`, texto: 'Acordos garantidos por 6 meses. Dentro do prazo paga-se o maior valor entre a comissão apurada e o acordo mínimo.' },
    { cel: `D${a + 1}`, texto: 'Célula de entrada. Informe aqui o mês em que os acordos passaram a valer; o fim da vigência é calculado automaticamente (6 meses).' },
  ];
  f.blocos = blocos;
  return f;
}

// ---------- Base Qlik ----------
function abaBaseQlik(d) {
  const f = new Folha(abaBase(d.diaCorte));
  const cab = ['Data', 'Cód. Fornecedor', 'Nome Fantasia Fornecedor', 'Segmento', 'Marca do Produto', 'Cód. Vendedor B2B', 'Vendedor B2B', 'Produto', 'Receita (- dev.)'];
  cab.forEach((v, i) => f.txt(`${letra(1 + i)}1`, v, i === 0 ? S.b_cab_data : i === 8 ? S.b_cab_valor : S.b_cab));
  const linhas = d.base && d.base.length ? d.base : [null];
  linhas.forEach((x, i) => {
    const r = i + 2;
    if (!x) { f.vazia(`A${r}`, S.b_data); f.vazia(`I${r}`, S.b_valor); return; }
    f.n(`A${r}`, x.data ? serial(x.data) : null, S.b_data);
    ['cod_fornecedor', 'fornecedor', 'segmento', 'marca', 'cod_vendedor', 'vendedor', 'produto'].forEach((k, j) => {
      const v = x[k];
      if (v == null || v === '') f.vazia(`${letra(2 + j)}${r}`, S.b_txt); else f.txt(`${letra(2 + j)}${r}`, v, S.b_txt);
    });
    f.n(`I${r}`, x.valor, S.b_valor);
  });
  const fim = linhas.length + 1;
  f.cols = [[1, 1, 11.6640625, 40], [2, 2, 19.44140625], [3, 3, 37.88671875], [4, 4, 24.44140625], [5, 5, 21.44140625], [6, 6, 22],
    [7, 7, 35.77734375], [8, 8, 49.44140625], [9, 9, 18.21875, 1]];
  f.vista = '<sheetView zoomScale="90" zoomScaleNormal="90" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView>';
  f.tabela = { nome: 'TabelaQlik', ref: `A1:I${fim}`, estilo: 'TableStyleMedium2', filtro: true, colunas: cab.map(n => ({ nome: n })) };
  f.notas = [{ cel: 'A1', texto: "Fonte: extração do Qlik, colada manualmente nesta aba. Única entrada de dados de vendas da planilha. Cole a nova extração a partir de A2 mantendo a mesma ordem de colunas; a TabelaQlik se expande e as três tabelas da aba 'Análise de comissões' recalculam sozinhas." }];
  return f;
}

// ---------- tudo junto ----------
export function folhasXlsx(d) {
  const campanha = abaCampanha(d);
  const contrato = abaContrato(d);
  const analise = abaAnalise(d, contrato.linhaContrato);
  const base = abaBaseQlik(d);
  return [campanha, contrato, analise, base];
}

// Células por aba, para os testes: { 'Análise de comissões': { E4: { v, f, s } } }
export function celulasXlsx(d) {
  return Object.fromEntries(folhasXlsx(d).map(f => [f.nome, Object.fromEntries(f.celulas)]));
}

// ---------- serialização ----------
const colNum = c => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const partes = refCel => { const m = /^([A-Z]+)(\d+)$/.exec(refCel); return { col: colNum(m[1]), lin: Number(m[2]) }; };

function sheetXml(f, compartilhadas, rels) {
  const porLinha = new Map();
  for (const [refCel, c] of f.celulas) {
    const { col, lin } = partes(refCel);
    if (!porLinha.has(lin)) porLinha.set(lin, []);
    porLinha.get(lin).push({ refCel, col, c });
  }
  const linhas = [...porLinha.keys()].sort((a, b) => a - b);
  let maxCol = 1;
  const corpo = linhas.map(lin => {
    const cels = porLinha.get(lin).sort((a, b) => a.col - b.col);
    maxCol = Math.max(maxCol, cels.at(-1).col);
    const al = f.alturas.get(lin);
    const atr = `${al ? ` ht="${al.ht}"${al.custom ? ' customHeight="1"' : ''}` : ''}${f.thickBot === lin ? ' thickBot="1"' : ''}`;
    return `<row r="${lin}"${atr}>${cels.map(({ refCel, c }) => {
      const s = c.s != null ? ` s="${c.s}"` : '';
      if (c.f) {
        const fx = `<f>${xml(c.f)}</f>`;
        if (typeof c.v === 'string') return `<c r="${refCel}"${s} t="str">${fx}<v>${xml(c.v)}</v></c>`;
        if (typeof c.v === 'number' && Number.isFinite(c.v)) return `<c r="${refCel}"${s}>${fx}<v>${c.v}</v></c>`;
        return `<c r="${refCel}"${s}>${fx}</c>`;
      }
      if (typeof c.v === 'number' && Number.isFinite(c.v)) return `<c r="${refCel}"${s}><v>${c.v}</v></c>`;
      if (typeof c.v === 'string' && c.v !== '') return `<c r="${refCel}"${s} t="s"><v>${compartilhadas(c.v)}</v></c>`;
      return `<c r="${refCel}"${s}/>`;
    }).join('')}</row>`;
  }).join('');
  const ultima = linhas.at(-1) || 1;
  const cols = f.cols ? `<cols>${f.cols.map(([de, ate, w, estilo, oculta]) =>
    `<col min="${de}" max="${ate}" width="${w}"${estilo != null ? ` style="${estilo}"` : ''}${oculta ? ' hidden="1"' : ''} customWidth="1"/>`).join('')}</cols>` : '';
  const merges = f.merges ? `<mergeCells count="${f.merges.length}">${f.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
  const pagina = f.pagina?.includes('pageMargins') ? f.pagina
    : `<pageMargins left="0.511811024" right="0.511811024" top="0.78740157499999996" bottom="0.78740157499999996" header="0.31496062000000002" footer="0.31496062000000002"/>${f.pagina || ''}`;
  const desenho = rels.desenho ? `<drawing r:id="${rels.desenho}"/>` : '';
  const legado = rels.vml ? `<legacyDrawing r:id="${rels.vml}"/>` : '';
  const tabs = rels.tabelas.length ? `<tableParts count="${rels.tabelas.length}">${rels.tabelas.map(id => `<tablePart r:id="${id}"/>`).join('')}</tableParts>` : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + (f.corAba ? `<sheetPr><tabColor rgb="${f.corAba}"/></sheetPr>` : '')
    + `<dimension ref="A1:${letra(maxCol)}${ultima}"/>`
    + `<sheetViews>${f.vista}</sheetViews>`
    + (f.formato || '<sheetFormatPr defaultRowHeight="14.4"/>')
    + cols + `<sheetData>${corpo}</sheetData>` + merges + pagina + desenho + legado + tabs + '</worksheet>';
}

// Igual ao modelo: Tabela1 ordenada por vendedor (A) e as da Análise por IDENTIFICAÇÃO2 (E),
// para o filtro do Excel abrir já com a seta de ordenação no lugar certo.
function ordem(t, ateDados) {
  if (!t.ordenarPor) return '';
  const [ini, fim] = ateDados.split(':');
  const l0 = Number(ini.match(/\d+$/)[0]), l1 = Number(fim.match(/\d+$/)[0]);
  if (l1 <= l0) return '';
  const col0 = ini.replace(/\d+$/, ''), col1 = fim.replace(/\d+$/, '');
  return `<sortState ref="${col0}${l0 + 1}:${col1}${l1}"><sortCondition ref="${t.ordenarPor}${l0}:${t.ordenarPor}${l1}"/></sortState>`;
}

function tabelaXml(t, id) {
  const ateDados = t.total ? t.ref.replace(/(\d+)$/, n => String(Number(n) - 1)) : t.ref;
  const cols = t.colunas.map((c, i) => {
    const tot = c.rotuloTotal ? ` totalsRowLabel="${xml(c.rotuloTotal)}"` : c.formulaTotal ? ' totalsRowFunction="custom"' : '';
    const dentro = c.formulaTotal ? `<totalsRowFormula>${xml(c.formulaTotal)}</totalsRowFormula>` : '';
    return dentro ? `<tableColumn id="${i + 1}" name="${xml(c.nome)}"${tot}>${dentro}</tableColumn>` : `<tableColumn id="${i + 1}" name="${xml(c.nome)}"${tot}/>`;
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + `<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${t.nome}" displayName="${t.nome}" ref="${t.ref}"`
    + (t.total ? ' totalsRowCount="1"' : ' totalsRowShown="0"') + '>'
    + `<autoFilter ref="${ateDados}"/>`
    + ordem(t, ateDados)
    + `<tableColumns count="${t.colunas.length}">${cols}</tableColumns>`
    + `<tableStyleInfo name="${t.estilo}" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`;
}

function notasXml(notas) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><authors><author>LYNKZ</author></authors><commentList>'
    + notas.map(n => `<comment ref="${n.cel}" authorId="0"><text><r><rPr><b/><sz val="9"/><color indexed="81"/><rFont val="Segoe UI"/><family val="2"/></rPr><t xml:space="preserve">${xml(n.texto)}</t></r></text></comment>`).join('')
    + '</commentList></comments>';
}

function vmlXml(notas, idmap) {
  const formas = notas.map((n, i) => {
    const { col, lin } = partes(n.cel);
    return `<v:shape id="_x0000_s${idmap * 1024 + 1 + i}" type="#_x0000_t202" style="position:absolute;margin-left:80pt;margin-top:2pt;width:140pt;height:70pt;z-index:${i + 1};visibility:hidden" fillcolor="infoBackground [80]" strokecolor="none [81]" o:insetmode="auto">`
      + '<v:fill color2="infoBackground [80]"/><v:shadow color="none [81]" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox>'
      + `<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${col}, 15, ${Math.max(0, lin - 2)}, 2, ${col + 2}, 15, ${lin + 3}, 16</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${lin - 1}</x:Row><x:Column>${col - 1}</x:Column></x:ClientData></v:shape>`;
  }).join('');
  return `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="${idmap}"/></o:shapelayout>`
    + '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>'
    + formas + '</xml>';
}

const base64Bytes = b64 => {
  if (typeof atob === 'function') return Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
  return new Uint8Array(Buffer.from(b64, 'base64'));
};

// → [{ nome, dados }] prontos para montarZip()
export function arquivosXlsx(d) {
  const folhas = folhasXlsx(d);
  const textos = new Map();
  const compartilhadas = s => { if (!textos.has(s)) textos.set(s, textos.size); return textos.get(s); };
  const arquivos = [];
  const tipos = [];
  let idTabela = 0, idDesenho = 0, idNota = 0;
  folhas.forEach((f, i) => {
    const n = i + 1;
    const rel = [];
    const rels = { tabelas: [] };
    for (const t of [f.tabela, ...(f.tabelas || [])].filter(Boolean)) {
      idTabela++;
      const rid = `rId${rel.length + 1}`;
      rel.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table${idTabela}.xml"/>`);
      rels.tabelas.push(rid);
      arquivos.push({ nome: `xl/tables/table${idTabela}.xml`, dados: tabelaXml(t, idTabela) });
      tipos.push(`<Override PartName="/xl/tables/table${idTabela}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>`);
    }
    if (f.desenho) {
      idDesenho++;
      const rid = `rId${rel.length + 1}`;
      rel.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${idDesenho}.xml"/>`);
      rels.desenho = rid;
      arquivos.push({ nome: `xl/drawings/drawing${idDesenho}.xml`, dados: f.desenho.xml });
      arquivos.push({ nome: `xl/drawings/_rels/drawing${idDesenho}.xml.rels`, dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/></Relationships>' });
      tipos.push(`<Override PartName="/xl/drawings/drawing${idDesenho}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    }
    if (f.notas?.length) {
      idNota++;
      const ridC = `rId${rel.length + 1}`;
      rel.push(`<Relationship Id="${ridC}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="../comments${idNota}.xml"/>`);
      const ridV = `rId${rel.length + 1}`;
      rel.push(`<Relationship Id="${ridV}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="../drawings/vmlDrawing${idNota}.vml"/>`);
      rels.vml = ridV;
      arquivos.push({ nome: `xl/comments${idNota}.xml`, dados: notasXml(f.notas) });
      arquivos.push({ nome: `xl/drawings/vmlDrawing${idNota}.vml`, dados: vmlXml(f.notas, idNota + 1) });
      tipos.push(`<Override PartName="/xl/comments${idNota}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>`);
    }
    arquivos.push({ nome: `xl/worksheets/sheet${n}.xml`, dados: sheetXml(f, compartilhadas, rels) });
    tipos.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    if (rel.length) arquivos.push({ nome: `xl/worksheets/_rels/sheet${n}.xml.rels`, dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rel.join('')}</Relationships>` });
  });
  const iBase = folhas.length - 1;
  const iAnalise = folhas.findIndex(f => f.nome === ABA_ANALISE);
  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + `<workbookPr/><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="21840" windowHeight="13020" tabRatio="798" activeTab="${iAnalise}"/></bookViews>`
    + `<sheets>${folhas.map((f, i) => `<sheet name="${xml(f.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>`
    + `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="${iBase}" hidden="1">${xml(ref(folhas[iBase].nome))}!$A$1:$I$1</definedName></definedNames>`
    + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
  const n = folhas.length;
  const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + folhas.map((f, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
    + `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>`
    + `<Relationship Id="rId${n + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    + `<Relationship Id="rId${n + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`;
  const lista = [...textos.keys()];
  const sst = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    + `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${lista.length}" uniqueCount="${lista.length}">`
    + lista.map(s => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('') + '</sst>';
  const tiposXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="png" ContentType="image/png"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>'
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
    + tipos.join('') + '</Types>';
  const agora = (d.geradoEm || '2026-01-01T00:00:00Z');
  return [
    { nome: '[Content_Types].xml', dados: tiposXml },
    { nome: '_rels/.rels', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { nome: 'docProps/core.xml', dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(d.titulo || 'Comissões Lynkz')}</dc:title><dc:creator>LYNKZ Campanhas</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${agora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${agora}</dcterms:modified></cp:coreProperties>` },
    { nome: 'docProps/app.xml', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>' },
    { nome: 'xl/workbook.xml', dados: workbook },
    { nome: 'xl/_rels/workbook.xml.rels', dados: wbRels },
    { nome: 'xl/theme/theme1.xml', dados: TEMA },
    { nome: 'xl/styles.xml', dados: ESTILOS },
    { nome: 'xl/sharedStrings.xml', dados: sst },
    { nome: 'xl/media/image1.png', dados: base64Bytes(LOGO_PNG_BASE64) },
    ...arquivos,
  ];
}
