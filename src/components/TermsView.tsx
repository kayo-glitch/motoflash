import React from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, Shield, AlertTriangle, User, CheckCircle, CreditCard } from 'lucide-react';

interface TermsViewProps {
  onBack?: () => void;
  onAccept?: () => void;
  showAcceptButton?: boolean;
}

export default function TermsView({ onBack, onAccept, showAcceptButton = false }: TermsViewProps) {
  const sections = [
    {
      icon: <Shield className="w-5 h-5" />,
      title: "1. Natureza do Serviço",
      text: "O MotoFlash é uma plataforma tecnológica de anúncios que atua exclusivamente como ponte de conexão entre usuários (passageiros/clientes) e condutores independentes. O MotoFlash não é uma empresa de transporte, não possui frota própria e não emprega motoristas."
    },
    {
      icon: <AlertTriangle className="w-5 h-5" />,
      title: "2. Isenção de Responsabilidade",
      text: "O usuário reconhece que o contrato de transporte e o pagamento são realizados diretamente entre o passageiro e o condutor, sem intermediação financeira da plataforma. O MotoFlash não se responsabiliza por: conduta de motoristas ou passageiros; condições mecânicas dos veículos; objetos perdidos ou danos decorrentes de acidentes."
    },
    {
      icon: <User className="w-5 h-5" />,
      title: "3. Responsabilidade do Condutor e Licenciamento (Alvará)",
      text: "O condutor declara, sob as penas da lei, ser o único responsável por possuir todas as licenças e autorizações exigidas pelos órgãos municipais e de trânsito (incluindo Alvará de Mototaxista, CNH categoria A e curso especializado). O condutor assume total responsabilidade por manter o veículo e sua documentação em dia perante a legislação vigente."
    },
    {
      icon: <CreditCard className="w-5 h-5" />,
      title: "4. Taxas de Manutenção e Monetização",
      text: "O MotoFlash reserva-se o direito de implementar taxas de manutenção ou planos de assinatura para o uso da plataforma. Caso decida iniciar a cobrança de mensalidades ou taxas, o MotoFlash compromete-se a enviar um aviso prévio de 30 (trinta) dias a todos os condutores cadastrados, informando os novos valores e condições."
    },
    {
      icon: <CheckCircle className="w-5 h-5" />,
      title: "5. Aceitação de Risco",
      text: "Ao utilizar o MotoFlash, o passageiro aceita que a escolha do condutor é de sua inteira responsabilidade, baseando-se nas informações fornecidas pelo próprio perfil do motorista."
    },
  ];

  return (
    <div className="h-full bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      {/* Header */}
      <div className="p-6 pt-16 flex items-center gap-4 flex-shrink-0 border-b border-zinc-900">
        {onBack && (
          <button onClick={onBack} className="p-3 bg-zinc-900 rounded-2xl text-zinc-400 active:bg-zinc-800">
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
        <div>
          <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-0.5">MotoFlash</p>
          <h1 className="text-2xl font-black tracking-tighter">Termos de <span className="text-yellow-400 italic">Uso</span></h1>
          <p className="text-[10px] text-zinc-600 uppercase tracking-widest font-black mt-1">Plataforma MotoFlash</p>
        </div>
      </div>

      {/* Conteúdo */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        {/* Aviso */}
        <div className="bg-yellow-400/10 border border-yellow-400/20 rounded-2xl p-4">
          <p className="text-xs text-yellow-400 font-bold leading-relaxed">
            Ao criar uma conta ou utilizar o MotoFlash, você concorda com todos os termos abaixo. Leia com atenção.
          </p>
        </div>

        {sections.map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="bg-zinc-900 border border-zinc-800 rounded-[2rem] p-5 space-y-3"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-zinc-800 rounded-xl text-yellow-400">
                {s.icon}
              </div>
              <h3 className="font-black text-sm tracking-tight">{s.title}</h3>
            </div>
            <p className="text-zinc-400 text-sm leading-relaxed pl-1">{s.text}</p>
          </motion.div>
        ))}

        <p className="text-zinc-600 text-xs text-center pb-4">
          Última atualização: Maio de 2026
        </p>
      </div>

      {/* Botão de aceitar (usado no cadastro) */}
      {showAcceptButton && onAccept && (
        <div className="p-6 border-t border-zinc-900 flex-shrink-0">
          <button
            onClick={onAccept}
            className="w-full py-5 bg-yellow-400 text-zinc-950 font-black rounded-2xl uppercase tracking-widest text-sm active:scale-95 transition-transform"
          >
            Li e Aceito os Termos
          </button>
        </div>
      )}
    </div>
  );
}
