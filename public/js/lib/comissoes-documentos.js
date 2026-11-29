// ============================================================
//  COMISSÕES — o que vai no recibo, na ADP dos PJ e no Excel do mês (funções puras).
//  Recebem o resultado de apurarMes() (lib/comissoes.js) e o cadastro; não desenham nada.
//  Quem desenha: comissoes-pdf.js (recibo e ADP) e comissoes-excel.js (lib/comissoes-xlsx.js + lib/zip.js).
//  Testes: tests/comissoes-documentos.test.mjs.
// ============================================================
import { ehPJ, rotuloMesComissao, arred, centavos, reais, secundariosDaLinha, textoContrato, somaMes } from './comissoes.js';
import { cpfValido, cnpjValido } from './regras.js';

// Abas do modelo da planilha. Ficam aqui, e não no escritor do .xlsx, para a tela não carregar o escritor.
export const ABA_CAMPANHA = 'Campanha mensal';
export const ABA_CONTRATO = 'Contrato de Resultado - Mês';
export const ABA_ANALISE = 'Análise de comissões';
export const abaBase = diaCorte => `Base Qlik ${Number(diaCorte) + 1} - ${Number(diaCorte)}`;
// Data civil "AAAA-MM-DD" → número de série de data do Excel.
export const serial = civil => {
  const [a, m, d] = String(civil).slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return null;
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5);
};

const soDigitos = v => String(v ?? '').replace(/\D/g, '');
export function documentoFormatado(v) {
  const d = soDigitos(v);
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return String(v ?? '');
}

// Dados de pagamento do PJ: obrigatórios no cadastro (tela e banco, migração 22) e no recibo e na ADP.
// Uma regra só: errosPj() dá a mensagem de cada campo; pendenciasPj(), o nome curto do que falta.
const documentoValido = v => { const d = soDigitos(v); return cpfValido(d) || cnpjValido(d); };
const CAMPOS_PJ = [
  ['pj_razao_social', 'razão social', c => !!String(c?.pj_razao_social || '').trim(), 'Informe a razão social.'],
  ['pj_documento', 'CNPJ', c => documentoValido(c?.pj_documento), 'CNPJ ou CPF inválido.'],
  ['pj_pix', 'chave PIX', c => !!String(c?.pj_pix || '').trim(), 'Informe a chave PIX.'],
  ['pj_banco', 'banco', c => !!String(c?.pj_banco || '').trim(), 'Informe o banco.'],
];
// → { campo: mensagem } (vazio = completo)
export const errosPj = c => Object.fromEntries(CAMPOS_PJ.filter(([, , ok]) => !ok(c)).map(([k, , , msg]) => [k, msg]));
// O que falta no cadastro de um PJ para sair no recibo e na ADP: ['razão social', 'CNPJ', …].
export const pendenciasPj = c => CAMPOS_PJ.filter(([, , ok]) => !ok(c)).map(([, rotulo]) => rotulo);

// ---------- recibo ----------
// Linhas do recibo de um PJ: [{ descricao, base, pct, valor }] (base e pct só nas comissões sobre venda).
// contratoMes: mês avaliado no Contrato de Resultado ("2026-09"): "Contrato de Resultado de setembro/2026 (01/09 a 30/09)".
export function itensRecibo(l, { contratoMes = '' } = {}) {
  const itens = [{ descricao: 'Comissão sobre a venda principal', base: l.venda_principal, pct: l.pct_principal, valor: l.comissao_principal }];
  // Uma linha por secundário com venda no mês, e "Outros fornecedores".
  for (const x of secundariosDaLinha(l)) {
    if (x.venda || x.comissao) itens.push({ descricao: `Comissão sobre ${x.nome === 'Farelo' ? 'o Farelo' : x.nome}`, base: x.venda, pct: x.pct ?? 0, valor: x.comissao });
  }
  if (l.venda_outros || l.comissao_outros) itens.push({ descricao: 'Comissão sobre outros fornecedores', base: l.venda_outros, pct: l.pct_outros ?? 0, valor: l.comissao_outros });
  if (l.contrato_valor) {
    const tc = contratoMes ? textoContrato(somaMes(contratoMes, 1)) : null;
    itens.push({ descricao: `Contrato de Resultado${tc ? ` de ${tc.barra} (${tc.periodo})` : ''}`, base: null, pct: null, valor: l.contrato_valor });
  }
  for (const p of l.premiacoes_lista || []) itens.push({ descricao: `Premiação de campanha: ${p.descricao}`, base: null, pct: null, valor: p.valor });
  for (const a of l.ajustes_lista || []) itens.push({ descricao: `${a.valor < 0 ? 'Desconto' : 'Acréscimo'}: ${a.motivo}`, base: null, pct: null, valor: a.valor });
  return itens;
}

// Recibos do mês: um por PJ com valor a pagar. → [{ linha, cadastro, itens, total, falta }]
export function recibosDoMes(resultado, cadastro) {
  const porId = new Map(cadastro.map(c => [c.id, c]));
  return resultado.linhas
    .filter(l => ehPJ(l) && l.valor_pagar > 0)
    .map(l => {
      const c = porId.get(l.id) || {};
      return { linha: l, cadastro: c, cnpj: documentoFormatado(c.pj_documento), itens: itensRecibo(l, { contratoMes: resultado.contrato_periodo?.mes }), total: l.valor_pagar, falta: pendenciasPj(c) };
    });
}

// ---------- ADP dos PJ (documentos diversos / NF) ----------
// Uma linha por PJ com valor a pagar. nfs: { [comissionado_id]: { numero, valor } } (digitado na hora; vence o gravado).
// → [{ id, nome, fornecedor, cnpj, nf, nf_valor, nf_gravada, diferenca, valor, observacao, favorecido, chave, banco, falta: [] }]
// O valor da NF já vem com o valor a pagar (v3.7.1): só o número da nota se digita. Um valor gravado ou
// digitado diferente continua valendo e avisa (diferenca); quem gera decide.
// nf_gravada: número e valor já gravados no mês (a ADP foi gerada com eles).
export function linhasAdpPj(resultado, cadastro, { nfs = {}, observacaoPadrao = '' } = {}) {
  return recibosDoMes(resultado, cadastro).map(({ linha: l, cadastro: c, falta }) => {
    const nf = String(nfs[l.id]?.numero ?? l.nf_numero ?? '').trim();
    const informado = nfs[l.id]?.valor ?? l.nf_valor ?? null;
    const nfValor = informado ?? l.valor_pagar;
    const faltando = [...falta];
    if (!nf) faltando.unshift('número da NF');
    return {
      id: l.id, nome: l.nome,
      fornecedor: String(c.pj_razao_social || l.nome).toUpperCase(),
      cnpj: documentoFormatado(c.pj_documento),
      nf, nf_valor: arred(nfValor), nf_gravada: !!(l.nf_numero && l.nf_valor != null), valor: l.valor_pagar,
      diferenca: centavos(nfValor) !== centavos(l.valor_pagar),
      observacao: c.adp_observacao || observacaoPadrao,
      favorecido: String(c.pj_razao_social || l.nome).toUpperCase(),
      chave: c.pj_pix || '', banco: String(c.pj_banco || '').toUpperCase(),
      falta: faltando,
    };
  });
}
export const totalLinhas = ls => reais(ls.reduce((s, l) => s + centavos(l.valor), 0));
export const NF_RE = /^[0-9A-Za-z./-]{1,20}$/;

// ---------- Excel do mês (modelo "Comissões Lynkz - Novembro 2026.xlsx") ----------
// modeloExcel() decide o que vai em cada aba; lib/comissoes-xlsx.js escreve o arquivo.
// Ajustes entram como linhas "Ajuste: motivo" da Campanha mensal, com sinal.
// base: linhas do Qlik ({ data, cod_fornecedor, … , valor }) ou null (aba Base vazia; vendas como valor).

const maiusculo = v => String(v || '').trim().toUpperCase();
const fracao = pct => (pct == null || pct === '' ? null : Math.round(Number(pct) * 1e6) / 1e8);
// "Equipe Capital · Equipe 01" → PERTENCIMENTO "EQUIPE CAPITAL", IDENTIFICAÇÃO "EQUIPE 01" (uma parte só: as duas iguais).
export function partesEquipe(equipe) {
  const [a, b] = String(equipe || '').split(/\s*[·|/]\s*|\s+-\s+/).map(x => x.trim()).filter(Boolean);
  return { pertencimento: maiusculo(a), identificacao: maiusculo(b || a) };
}
const mesesEntre = (ini, fim) => {
  const [a1, m1, d1] = ini.split('-').map(Number);
  const [a2, m2, d2] = fim.split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1) + (d2 >= d1 - 1 ? 1 : 0);
};

export function modeloExcel(resultado, { parametros, cadastro = [], premiacoes = [], ajustes = [], base = null }) {
  const p = parametros;
  const porId = new Map(cadastro.map(c => [c.id, c]));
  const qlikDe = l => l.nome_qlik || (porId.get(l.id)?.nomes_qlik || [])[0] || l.nome;
  const ativas = new Map(resultado.linhas.map(l => [l.id, qlikDe(l)]));

  // Campanha mensal: premiações e, depois, os ajustes (com sinal)
  const campanha = [
    ...premiacoes.filter(x => x.ativo !== false && ativas.has(x.comissionado_id))
      .map(x => ({ participante: ativas.get(x.comissionado_id), campanha: x.descricao || 'Premiação', valor: arred(x.valor) })),
    ...ajustes.filter(x => x.ativo !== false && ativas.has(x.comissionado_id))
      .map(x => ({ participante: ativas.get(x.comissionado_id), campanha: `Ajuste: ${x.motivo || x.descricao || ''}`.trim(), valor: arred(x.valor) })),
  ];
  const campPor = new Map();
  for (const x of campanha) campPor.set(x.participante, (campPor.get(x.participante) || 0) + x.valor);

  // Secundários: os da regra do mês (Farelo primeiro); com só o Farelo, a planilha sai igual ao modelo.
  const secs = (resultado.regras?.secundarios?.length ? resultado.regras.secundarios : [{ codigo: String(p.cod_farelo ?? '6610'), nome: 'Farelo' }])
    .map(x => ({ codigo: String(x.codigo), nome: x.nome }))
    .sort((a, b) => (b.nome === 'Farelo') - (a.nome === 'Farelo'));
  const principalLista = resultado.regras?.principalModo === 'lista';
  const comOutros = principalLista || resultado.linhas.some(l => l.venda_outros || l.comissao_outros);

  const ordem = (a, b) => qlikDe(a).localeCompare(qlikDe(b), 'pt-BR', { sensitivity: 'base' });
  const pessoa = l => {
    const pj = ehPJ(l);
    const c = porId.get(l.id) || {};
    const eq = partesEquipe(c.equipe || l.equipe);
    const sl = secs.map(x => secundariosDaLinha(l).find(y => String(y.codigo) === x.codigo) || { venda: 0, pct: null, comissao: 0 });
    const qlik = qlikDe(l);
    const camp = arred(campPor.get(qlik) || 0);
    const linha = {
      pert: eq.pertencimento, ident: eq.identificacao, nome: pj ? maiusculo(c.nome || l.nome) : '', qlik,
      regime: pj ? 'PJ' : 'CLT',
      pctP: fracao(l.pct_principal), pctO: fracao(l.pct_outros ?? 0),
      vP: l.venda_principal, vO: l.venda_outros || 0, vT: l.venda_total,
      cP: l.venda_principal * fracao(l.pct_principal), cO: (l.venda_outros || 0) * (fracao(l.pct_outros) || 0),
      camp,
    };
    sl.forEach((x, i) => {
      linha[`pctS${i}`] = fracao(x.pct ?? 0);
      linha[`vS${i}`] = x.venda;
      linha[`cS${i}`] = x.venda * (fracao(x.pct) || 0);
    });
    linha.cT = linha.cP + linha.cO + sl.reduce((s, x, i) => s + linha[`cS${i}`], 0);
    if (pj) {
      linha.contrato = l.contrato_valor || 0;
      linha.pagar = linha.cT + camp + linha.contrato;
    } else {
      linha.soma = linha.cT + camp;
      linha.acordo = l.acordo ? l.acordo.valor : null;
      linha.pagar = linha.acordo != null ? Math.max(linha.soma, linha.acordo) : linha.soma;
    }
    return linha;
  };
  const clt = resultado.linhas.filter(l => !ehPJ(l)).sort(ordem).map(pessoa);
  const pjs = resultado.linhas.filter(ehPJ).sort(ordem);
  const pj = pjs.map(pessoa);

  // Contrato de Resultado: só quem tem meta no mês, como no modelo.
  const contrato = {
    gatilhoPos: Number(p.contrato_gatilho_positivacao), gatilhoFat: Number(p.contrato_gatilho_faturamento),
    limite: Number(p.contrato_limite_faixa), pct1: Number(p.contrato_pct_faixa1), pct2: Number(p.contrato_pct_faixa2),
    linhas: pjs.filter(l => l.contrato?.meta_faturamento > 0 && l.contrato?.meta_positivacao > 0).map(l => {
      const c = l.contrato;
      return { participante: qlikDe(l), meta_fat: c.meta_faturamento, real_fat: c.realizado_faturamento || 0, meta_pos: c.meta_positivacao,
        real_pos: c.positivados || 0, premio: c.atingiu ? c.valor : 'Sem Premiação',
        pct_fat: c.pct_faturamento != null ? c.pct_faturamento / 100 : null, pct_pos: c.pct_positivacao != null ? c.pct_positivacao / 100 : null,
        conferencia: l.venda_total };
    }),
  };

  // Acordos mínimos (CLT): uma vigência na planilha, como no modelo (início mais antigo e fim mais distante).
  const acordos = resultado.linhas.filter(l => !ehPJ(l) && l.acordo).map(l => l.acordo);
  const inicio = acordos.map(a => a.inicio).filter(Boolean).sort()[0];
  const fim = acordos.map(a => a.fim).filter(Boolean).sort().at(-1);
  const vigencia = inicio && fim ? { inicio, fim, meses: mesesEntre(inicio, fim) } : null;
  if (vigencia) {
    const [a, m, d] = vigencia.inicio.split('-').map(Number);
    vigencia.fim = new Date(Date.UTC(a, m - 1 + vigencia.meses, d) - 864e5).toISOString().slice(0, 10);
    const ate = serial(vigencia.fim);
    clt.forEach(x => { if (x.acordo != null) x.ate = ate; });
  }

  const dados = {
    titulo: `Comissões Lynkz - ${rotuloMesComissao(resultado.mes)}`,
    diaCorte: p.dia_corte, campanha, contrato, secundarios: secs, principalLista, comOutros, clt, pj, acordos: vigencia,
    base: Array.isArray(base) ? base : [],
  };
  // Sem acento no nome do arquivo: alguns navegadores trocam nomes com acento por "download".
  const arquivo = `Comissoes Lynkz - ${rotuloMesComissao(resultado.mes)}.xlsx`.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return { dados, arquivo, abas: [ABA_CAMPANHA, ABA_CONTRATO, ABA_ANALISE, abaBase(p.dia_corte)] };
}
