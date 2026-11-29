// Excel das comissões do mês, igual ao modelo "Comissões Lynkz - Novembro 2026.xlsx".
// O conteúdo vem de lib/comissoes-documentos.js → modeloExcel(); o arquivo (estilos, tabelas, fórmulas, logotipo)
// é montado por lib/comissoes-xlsx.js e compactado por lib/zip.js. Sem biblioteca externa.
import { modeloExcel } from './lib/comissoes-documentos.js';
import { arquivosXlsx } from './lib/comissoes-xlsx.js';
import { montarZip } from './lib/zip.js';

const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// resultado: apurarMes · opcoes: { parametros, cadastro, premiacoes, ajustes, base }
export async function gerarExcelComissoes(resultado, opcoes) {
  const { dados, arquivo, abas } = modeloExcel(resultado, opcoes);
  const bytes = await montarZip(arquivosXlsx({ ...dados, geradoEm: new Date().toISOString().replace(/\.\d+Z$/, 'Z') }));
  return { bytes, arquivo, abas };
}

export async function baixarExcelComissoes(resultado, opcoes) {
  const { bytes, arquivo, abas } = await gerarExcelComissoes(resultado, opcoes);
  const url = URL.createObjectURL(new Blob([bytes], { type: TIPO }));
  const a = document.createElement('a');
  a.href = url; a.download = arquivo; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return { arquivo, abas };
}
