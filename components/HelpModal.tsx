import React from 'react';

interface HelpModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose }) => {
    if (!isOpen) {
        return null;
    }

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-3xl w-full relative max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-gray-800 text-3xl font-bold">&times;</button>
                <h2 className="text-2xl font-bold mb-6 text-gray-800">Como usar o Gemini e conectar ao ClickUp</h2>

                <div className="space-y-8">
                    <div>
                        <h3 className="text-xl font-semibold mb-3 text-green-600">Gemini API Key</h3>
                        <ol className="list-decimal list-inside space-y-2 text-gray-700">
                            <li>Acesse o <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Google AI Studio</a>.</li>
                            <li>Faça login com sua conta Google.</li>
                            <li>Clique em <strong>"Get API key"</strong>.</li>
                            <li>Clique em <strong>"Create API key"</strong> em um novo projeto.</li>
                            <li>Copie a chave gerada e cole no campo correspondente na aplicação e clique em "Salvar Chave".</li>
                        </ol>
                    </div>
                    <div>
                        <h3 className="text-xl font-semibold mb-3 text-blue-600">Conexão com ClickUp (OAuth)</h3>
                        <p className="text-gray-700">Você não precisa de API Key do ClickUp. Faça login com Google no app e use o botão "Conectar ClickUp" para autorizar via OAuth. O token será salvo com segurança no servidor.</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default HelpModal;
