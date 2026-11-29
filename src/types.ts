export interface QuizOption {
  letter: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  chapter: number;
  chapterTitle: string;
  num: string;
  question: string;
  options: QuizOption[];
  correctIndex: number;
  explanation: string;
}

export interface ChapterInfo {
  id: number;
  title: string;
  count: number;
}

export interface QuestionBank {
  title: string;
  chapters: ChapterInfo[];
  total: number;
  questions: QuizQuestion[];
}

export interface AnswerRecord {
  selectedIndex: number;
  isCorrect: boolean;
}
