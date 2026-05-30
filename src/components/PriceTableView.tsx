import React from 'react';
import { ChevronLeft, MapPin } from 'lucide-react';

const PRICES = [
  { de: 'QUALQUER BAIRRO', para: 'Perímetro Urbano', valor: 'R$ 8,00' },
  { de: 'LOCAIS ESPECÍFICOS', para: 'IFBA / Policlínica / AGES', valor: 'R$ 10,00' },
  { de: 'SAÍDA DA CIDADE', para: 'Atacadão / Entre Vilas', valor: 'R$ 10,00' },
  { de: 'LOCAL ESPECÍFICO', para: 'CETEP', valor: 'R$ 12,00' },
  { de: 'ZONA RURAL E REGIÃO', para: 'Povoados e Cidades', valor: 'A Combinar' },
  // Adicione os valores reais de Irecê aqui
];

export default function PriceTableView({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex flex-col h-full bg-zinc-950 text-white">
      <div className="p-6 flex items-center gap-4">
        <button onClick={onBack} className="p-2 hover:bg-zinc-900 rounded-full">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div>
          <h2 className="text-xl font-black italic uppercase">Tabela de Preços</h2>
          <p className="text-[10px] text-yellow-400 uppercase font-black tracking-[0.25em]">Irecê</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pb-6">
        <div className="mb-4 bg-yellow-400/10 border border-yellow-400/20 rounded-2xl p-4">
          <p className="text-sm font-bold text-yellow-200 leading-relaxed">
            Valores de referência para corridas em Irecê.
          </p>
        </div>

        <div className="space-y-3">
          {PRICES.map((item, index) => (
            <div key={index} className="bg-zinc-900 p-5 rounded-[2rem] border border-zinc-800 flex justify-between items-center">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-xs text-zinc-500 uppercase font-bold tracking-widest">
                  <MapPin className="w-3 h-3 text-yellow-500" />
                  {item.de}
                </div>
                <div className="text-lg font-bold text-zinc-200">{item.para}</div>
              </div>
              <div className="text-xl font-black text-yellow-500 italic">
                {item.valor}
              </div>
            </div>
          ))}
        </div>
        
        <p className="mt-8 text-center text-xs text-zinc-600 font-medium leading-relaxed">
          * Valores fixos para corridas simples. <br/>
        </p>

        <div className="mt-4 bg-zinc-900 border border-zinc-800 rounded-2xl p-5 text-center">
          <p className="text-sm font-black text-zinc-100">Não viu sua cidade aqui?</p>
          <p className="mt-2 text-xs text-zinc-500 font-bold leading-relaxed">
            Se você é de outra cidade e quer sugerir os valores da sua cidade, mande uma mensagem para o nosso Suporte no app!
          </p>
        </div>
      </div>
    </div>
  );
}
