// Error taxonomy for self-assessment after revealing the answer.
// `grade` is the scheduling grade the error implies (0 = total failure … 4 = easy).
// When several are selected, the lowest grade wins.

export type ErrorId =
  | 'forgot' | 'shape' | 'forgotRadical' | 'swapRadical' | 'forgotPhonetic' | 'confused'
  | 'missingStroke' | 'extraStroke' | 'wrongStroke' | 'position' | 'order' | 'hard' | 'easy';

export interface ErrorType {
  id: ErrorId; grade: number; pt: string; en: string; zh: string;
  /** what part of the character the error concerns — used in pattern analysis */
  aspect: 'recall' | 'component' | 'stroke' | 'layout' | 'success';
  ok?: boolean; // counts as a correct written answer
}

export const ERROR_TYPES: ErrorType[] = [
  { id: 'forgot', grade: 0, zh: '完全忘了', pt: 'Esqueci completamente', en: 'Forgot completely', aspect: 'recall' },
  { id: 'shape', grade: 1, zh: '只记得大概样子', pt: 'Lembrei apenas do formato geral', en: 'Only remembered the general shape', aspect: 'recall' },
  { id: 'forgotRadical', grade: 1, zh: '忘了部首', pt: 'Esqueci o radical', en: 'Forgot the radical', aspect: 'component' },
  { id: 'swapRadical', grade: 1, zh: '写错部首', pt: 'Troquei o radical', en: 'Used the wrong radical', aspect: 'component' },
  { id: 'forgotPhonetic', grade: 1, zh: '忘了声旁', pt: 'Esqueci o componente fonético', en: 'Forgot the phonetic component', aspect: 'component' },
  { id: 'confused', grade: 1, zh: '和别的字混淆', pt: 'Confundi com outro caractere', en: 'Confused with another character', aspect: 'recall' },
  { id: 'missingStroke', grade: 2, zh: '少写一笔', pt: 'Esqueci um traço', en: 'Missed a stroke', aspect: 'stroke' },
  { id: 'extraStroke', grade: 2, zh: '多写一笔', pt: 'Acrescentei um traço indevido', en: 'Added an extra stroke', aspect: 'stroke' },
  { id: 'wrongStroke', grade: 2, zh: '笔画写错', pt: 'Escrevi um traço incorretamente', en: 'Wrote a stroke incorrectly', aspect: 'stroke' },
  { id: 'position', grade: 2, zh: '部件位置错', pt: 'Posicionei os componentes incorretamente', en: 'Misplaced components', aspect: 'layout' },
  { id: 'order', grade: 3, zh: '笔顺错', pt: 'Errei a ordem dos traços', en: 'Wrong stroke order', aspect: 'stroke', ok: true },
  { id: 'hard', grade: 3, zh: '写对了，但很吃力', pt: 'Escrevi corretamente, mas com dificuldade', en: 'Correct, but with difficulty', aspect: 'success', ok: true },
  { id: 'easy', grade: 4, zh: '写对了，很轻松', pt: 'Escrevi corretamente e com facilidade', en: 'Correct and easy', aspect: 'success', ok: true },
];

export const ERROR_BY_ID = Object.fromEntries(ERROR_TYPES.map((e) => [e.id, e])) as Record<ErrorId, ErrorType>;

export function gradeFromErrors(ids: ErrorId[]): number {
  if (!ids.length) return -1;
  return Math.min(...ids.map((id) => ERROR_BY_ID[id].grade));
}

export const isFailure = (ids: ErrorId[]) => ids.some((id) => !ERROR_BY_ID[id].ok);
