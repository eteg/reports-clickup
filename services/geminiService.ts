import type { ClickUpTask } from "../types";

// Interface para o resumo estruturado de cada tarefa
export interface StructuredTaskSummary {
    id: string;
    name: string;
    url: string;
    summary: string;
    numericalAnalysis: string;
    mainChallenge: string;
    assignees: string[];
    taskType: string;
    status: string;
}

// Gemini é chamado exclusivamente pelo backend (Cloud Functions) usando as permissões do projeto.
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export const generateTaskSummaries = async (
    tasks: ClickUpTask[], 
    customTaskTypes: {id: string, name: string}[],
    apiKey: string,
    onProgress: (progress: number, total: number) => void
): Promise<StructuredTaskSummary[]> => {
    const model = 'models/gemini-1.5-flash-latest';
    const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const results: StructuredTaskSummary[] = [];
    let completed = 0;

    for (const task of tasks) {
        const assignees = (task.assignees || []).map(a => a.username).join(', ') || 'Ninguém';
        const completionTimestamp = Math.max(
            parseInt((task as any).date_closed || '0', 10),
            parseInt((task as any).date_done || '0', 10)
        );
        const isLate = (task as any).due_date && completionTimestamp > parseInt((task as any).due_date, 10);
        const comments = (task as any).comments && (task as any).comments.length > 0
            ? (task as any).comments.map((c: any) => `[${new Date(c.date).toLocaleDateString('pt-BR')}] ${c.user.username}: ${c.comment_text}`).join('\n')
            : 'Nenhum comentário.';
        const taskTypeName = (task as any).custom_item_id
            ? (customTaskTypes.find((type: any) => parseInt(type.id, 10) === (task as any).custom_item_id)?.name || 'Tipo Desconhecido')
            : 'Task Padrão';

        const taskDataContext = `
- Título: "${task.name}"
- Status: ${(task as any).status.status}
- Responsáveis: ${assignees}
- Tempo Estimado: ${task.time_estimate ? (task.time_estimate / 3600000).toFixed(1) + 'h' : 'N/A'}
- Tempo Realizado: ${task.time_spent ? (task.time_spent / 3600000).toFixed(1) + 'h' : 'N/A'}
- Data de Entrega Planejada: ${(task as any).due_date ? new Date(parseInt((task as any).due_date, 10)).toLocaleDateString('pt-BR') : 'N/A'}
- Data de Conclusão Real: ${completionTimestamp > 0 ? new Date(completionTimestamp).toLocaleDateString('pt-BR') : 'N/A'}
- Foi entregue com atraso?: ${isLate ? 'Sim' : 'Não'}
- Descrição: ${task.description ? task.description.substring(0, 200) + '...' : 'Nenhuma.'}
- Comentários: ${comments.substring(0, 500)}
        `;

        const prompt = `Analise os dados da tarefa a seguir e extraia as informações solicitadas no formato JSON.\n\n**Dados da Tarefa:**\n${taskDataContext}\n\n**Sua Tarefa:**\nResponda APENAS com um objeto JSON válido que siga o schema abaixo.\n\n**Schema JSON:**\n- summary: Um resumo de uma frase sobre o que foi feito na tarefa.\n- numericalAnalysis: Uma análise curta comparando tempo estimado vs. realizado e se a entrega foi feita no prazo.\n- mainChallenge: O principal desafio, problema ou ponto de bloqueio identificado a partir dos comentários ou da análise numérica (Ex: "Excedeu a estimativa em 4h", "Atrasou 2 dias", "Bloqueado por dependência externa"). Se nenhum desafio for óbvio, retorne "Nenhum desafio aparente".`;

        try {
            const resp = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: prompt }]}],
                    generationConfig: { responseMimeType: 'application/json' }
                })
            });
            const data = await resp.json();
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
            let parsed: any = {};
            try { parsed = JSON.parse(text); } catch { parsed = {}; }
            results.push({
                id: task.id,
                name: task.name,
                url: task.url,
                summary: parsed.summary || '—',
                numericalAnalysis: parsed.numericalAnalysis || '—',
                mainChallenge: parsed.mainChallenge || '—',
                assignees: (task.assignees || []).map((a: any) => a.username),
                taskType: taskTypeName,
                status: (task as any).status.status,
            });
        } catch (e) {
            results.push({
                id: task.id,
                name: task.name,
                url: task.url,
                summary: 'Erro ao analisar esta tarefa.',
                numericalAnalysis: 'N/A',
                mainChallenge: 'N/A',
                assignees: (task.assignees || []).map((a: any) => a.username),
                taskType: taskTypeName,
                status: (task as any).status.status,
            });
        } finally {
            completed += 1;
            onProgress(completed, tasks.length);
        }
    }

    return results;
};

export const generateFinalSummary = async (prompt: string, apiKey: string): Promise<string> => {
    const model = 'models/gemini-1.5-flash-latest';
    const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }]}] })
    });
    const data = await resp.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return text;
};
