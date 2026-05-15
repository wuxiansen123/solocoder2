import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import Papa from 'papaparse';

const ImportExport: React.FC = () => {
  const { currentBook, accounts, categories, transactions, refreshTransactions } = useApp();
  const [activeTab, setActiveTab] = useState<'import' | 'export'>('import');
  const [importData, setImportData] = useState<any[]>([]);
  const [mapping, setMapping] = useState<any>({});
  const [importResult, setImportResult] = useState<any>(null);
  const [fileLoaded, setFileLoaded] = useState(false);

  const csvColumns = ['日期', '类型', '分类', '账户', '金额', '备注'];
  const systemFields = [
    { value: 'transaction_date', label: '交易日期' },
    { value: 'type', label: '类型 (income/expense)' },
    { value: 'category_id', label: '分类ID' },
    { value: 'account_id', label: '账户ID' },
    { value: 'amount', label: '金额' },
    { value: 'notes', label: '备注' },
    { value: 'skip', label: '跳过此字段' }
  ];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      complete: (results) => {
        setImportData(results.data);
        setFileLoaded(true);
        setImportResult(null);
        
        const firstRow = results.data[0];
        if (firstRow) {
          const autoMapping: any = {};
          Object.keys(firstRow).forEach(col => {
            if (col.includes('日期') || col.includes('date')) autoMapping[col] = 'transaction_date';
            else if (col.includes('类型') || col.includes('type')) autoMapping[col] = 'type';
            else if (col.includes('分类') || col.includes('category')) autoMapping[col] = 'category_id';
            else if (col.includes('账户') || col.includes('account')) autoMapping[col] = 'account_id';
            else if (col.includes('金额') || col.includes('amount')) autoMapping[col] = 'amount';
            else if (col.includes('备注') || col.includes('note')) autoMapping[col] = 'notes';
          });
          setMapping(autoMapping);
        }
      },
      error: (error) => {
        console.error('解析CSV错误:', error);
        alert('解析CSV文件失败，请检查文件格式');
      }
    });
  };

  const handleImport = async () => {
    if (!currentBook) return;
    
    const successItems: any[] = [];
    const errorItems: any[] = [];

    for (let i = 0; i < importData.length; i++) {
      const row = importData[i];
      const item: any = { book_id: currentBook.id };
      let hasError = false;
      const errors: string[] = [];

      Object.entries(mapping).forEach(([csvCol, systemField]) => {
        if (systemField === 'skip') return;
        
        const value = row[csvCol];
        switch (systemField) {
          case 'transaction_date':
            if (!value) {
              errors.push('日期不能为空');
            } else {
              item.transaction_date = value;
            }
            break;
          case 'type':
            if (!value || !['income', 'expense', '收入', '支出'].includes(value)) {
              errors.push('类型必须是收入/支出或 income/expense');
            } else {
              item.type = value === '收入' ? 'income' : value === '支出' ? 'expense' : value;
            }
            break;
          case 'category_id':
            const cat = categories.find(c => c.name === value && c.type === item.type);
            if (!cat) {
              errors.push(`找不到分类: ${value}`);
            } else {
              item.category_id = cat.id;
            }
            break;
          case 'account_id':
            const acc = accounts.find(a => a.name === value);
            if (!acc) {
              errors.push(`找不到账户: ${value}`);
            } else {
              item.account_id = acc.id;
            }
            break;
          case 'amount':
            const amount = parseFloat(value);
            if (isNaN(amount) || amount <= 0) {
              errors.push('金额必须是正数');
            } else {
              item.amount = Math.round(amount * 100);
            }
            break;
          case 'notes':
            item.notes = value || '';
            break;
        }
      });

      if (errors.length > 0) {
        hasError = true;
        errorItems.push({ row: i + 2, data: row, errors });
      } else {
        successItems.push(item);
      }
    }

    if (successItems.length > 0) {
      const response = await window.electronAPI.transactions.bulkImport(successItems);
      if (response.success) {
        refreshTransactions();
      }
    }

    setImportResult({ success: successItems.length, errors: errorItems });
  };

  const handleExportCSV = async () => {
    const exportData = transactions.map(tx => ({
      日期: tx.transaction_date,
      类型: tx.type === 'income' ? '收入' : tx.type === 'expense' ? '支出' : '转账',
      分类: tx.category_name || '',
      账户: tx.account_name || '',
      金额: Math.abs(tx.amount) / 100,
      备注: tx.notes || ''
    }));

    const csv = Papa.unparse(exportData);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    
    const result = await window.electronAPI.dialog.showSaveDialog({
      filters: [{ name: 'CSV文件', extensions: ['csv'] }],
      defaultPath: `交易记录_${new Date().toISOString().slice(0, 10)}.csv`
    });

    if (!result.canceled && result.filePath) {
      const buffer = Buffer.from(await blob.arrayBuffer());
      const fs = require('fs');
      fs.writeFileSync(result.filePath, buffer);
      alert('导出成功！');
    }
  };

  const handleExportPDF = async () => {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    
    const doc = new jsPDF();
    
    doc.setFontSize(20);
    doc.text('交易记录导出', 105, 20, { align: 'center' });
    
    doc.setFontSize(12);
    doc.text(`账本: ${currentBook?.name || '默认账本'}`, 14, 35);
    doc.text(`导出日期: ${new Date().toLocaleDateString('zh-CN')}`, 14, 45);

    const tableData = transactions.map(tx => [
      tx.transaction_date,
      tx.type === 'income' ? '收入' : tx.type === 'expense' ? '支出' : '转账',
      tx.category_name || '',
      tx.account_name || '',
      (Math.abs(tx.amount) / 100).toFixed(2),
      tx.notes || ''
    ]);

    autoTable(doc, {
      head: [['日期', '类型', '分类', '账户', '金额', '备注']],
      body: tableData,
      startY: 60
    });

    const result = await window.electronAPI.dialog.showSaveDialog({
      filters: [{ name: 'PDF文件', extensions: ['pdf'] }],
      defaultPath: `交易记录_${new Date().toISOString().slice(0, 10)}.pdf`
    });

    if (!result.canceled && result.filePath) {
      doc.save(result.filePath);
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">数据导入导出</h1>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="flex border-b">
          <button
            onClick={() => setActiveTab('import')}
            className={`flex-1 py-4 px-6 font-medium transition-colors ${
              activeTab === 'import'
                ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            📥 数据导入
          </button>
          <button
            onClick={() => setActiveTab('export')}
            className={`flex-1 py-4 px-6 font-medium transition-colors ${
              activeTab === 'export'
                ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            📤 数据导出
          </button>
        </div>

        <div className="p-6">
          {activeTab === 'import' ? (
            <div className="space-y-6">
              {!fileLoaded ? (
                <div className="border-2 border-dashed border-gray-300 rounded-xl p-12 text-center">
                  <div className="text-5xl mb-4">📁</div>
                  <div className="text-lg text-gray-600 mb-4">点击或拖拽CSV文件到此处</div>
                  <div className="text-sm text-gray-400 mb-6">
                    支持的列：日期、类型、分类、账户、金额、备注
                  </div>
                  <label className="inline-block">
                    <input
                      type="file"
                      accept=".csv"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <span className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors cursor-pointer">
                      选择CSV文件
                    </span>
                  </label>
                </div>
              ) : (
                <>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="font-medium text-gray-800">已加载文件</span>
                        <span className="ml-2 text-gray-500">（共 {importData.length} 条记录）</span>
                      </div>
                      <button
                        onClick={() => {
                          setFileLoaded(false);
                          setImportData([]);
                          setMapping({});
                          setImportResult(null);
                        }}
                        className="text-sm text-red-600 hover:text-red-700"
                      >
                        重新选择
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-medium text-gray-800 mb-3">字段映射配置</h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {importData[0] && Object.keys(importData[0]).map(col => (
                        <div key={col} className="flex items-center gap-2 bg-gray-50 rounded-lg p-3">
                          <span className="text-sm text-gray-600 flex-shrink-0 min-w-[80px]">{col}</span>
                          <span className="text-gray-400">→</span>
                          <select
                            value={mapping[col] || ''}
                            onChange={e => setMapping({ ...mapping, [col]: e.target.value })}
                            className="flex-1 px-2 py-1 border rounded text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                          >
                            <option value="">请选择</option>
                            {systemFields.map(f => (
                              <option key={f.value} value={f.value}>{f.label}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-medium text-gray-800 mb-3">数据预览（前5条）</h3>
                    <div className="overflow-x-auto border rounded-lg">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                          <tr>
                            {importData[0] && Object.keys(importData[0]).map(col => (
                              <th key={col} className="px-4 py-2 text-left text-gray-600 font-medium">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {importData.slice(0, 5).map((row, i) => (
                            <tr key={i} className="border-t">
                              {Object.values(row).map((val, j) => (
                                <td key={j} className="px-4 py-2 text-gray-800 truncate max-w-xs">
                                  {String(val || '')}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {importResult && (
                    <div className={`rounded-lg p-4 ${
                      importResult.errors.length === 0 ? 'bg-green-50' : 'bg-yellow-50'
                    }`}>
                      <div className="font-medium mb-2">
                        导入完成！成功 {importResult.success} 条
                        {importResult.errors.length > 0 && `，失败 ${importResult.errors.length} 条`}
                      </div>
                      {importResult.errors.length > 0 && (
                        <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
                          {importResult.errors.slice(0, 10).map((err: any, i: number) => (
                            <div key={i} className="text-sm text-red-600">
                              第 {err.row} 行: {err.errors.join(', ')}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      onClick={handleImport}
                      className="px-6 py-3 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors flex items-center gap-2"
                    >
                      <span>✅</span>
                      <span>开始导入</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="text-gray-600 mb-6">
                导出交易记录为 CSV 或 PDF 格式，方便备份和查看。
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="border rounded-xl p-6 hover:border-blue-300 transition-colors">
                  <div className="text-4xl mb-4">📊</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-2">导出 CSV</h3>
                  <p className="text-sm text-gray-500 mb-4">
                    逗号分隔值格式，可使用 Excel、Numbers 等软件打开编辑。
                  </p>
                  <button
                    onClick={handleExportCSV}
                    className="w-full py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                  >
                    导出 CSV
                  </button>
                </div>

                <div className="border rounded-xl p-6 hover:border-blue-300 transition-colors">
                  <div className="text-4xl mb-4">📄</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-2">导出 PDF</h3>
                  <p className="text-sm text-gray-500 mb-4">
                    可移植文档格式，适合打印、存档和分享。
                  </p>
                  <button
                    onClick={handleExportPDF}
                    className="w-full py-3 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
                  >
                    导出 PDF
                  </button>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-4">
                <div className="font-medium text-gray-700 mb-2">导出统计</div>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500">交易总数:</span>
                    <span className="ml-2 font-medium text-gray-800">{transactions.length} 条</span>
                  </div>
                  <div>
                    <span className="text-gray-500">收入笔数:</span>
                    <span className="ml-2 font-medium text-green-600">
                      {transactions.filter(t => t.type === 'income').length} 条
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500">支出笔数:</span>
                    <span className="ml-2 font-medium text-red-600">
                      {transactions.filter(t => t.type === 'expense').length} 条
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportExport;
