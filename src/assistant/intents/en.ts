import type { IntentLexicon } from '../types';

/**
 * English keywords for the assistant's intent matcher. Phrases are matched on
 * word boundaries in lower-cased text. PHASE 6: add ha.ts / yo.ts / ig.ts with
 * the same shape; intents/index.ts picks the file by UI language.
 * Includes Nigerian English ("how far am I", "how much be the fee").
 */
export const en: IntentLexicon = {
  human: ['human', 'advisor', 'adviser', 'real person', 'a person', 'agent', 'talk to someone', 'speak to someone', 'call me', 'customer care', 'support team'],
  progress: ['how far am i', 'how far have i', 'my progress', 'progress in', 'how am i doing', 'where am i in', 'how much is left', 'how much left', 'am i done', 'how many modules'],
  fee: ['cost', 'costs', 'price', 'fee', 'fees', 'how much', 'pay for', 'payment', 'instalment', 'instalments', 'installment', 'installments', 'naira', 'afford', 'expensive'],
  next: ['what next', "what's next", 'next step', 'what should i do', 'what do i do', 'where did i stop', 'where i stopped', 'left off', 'what now'],
  search: ['find', 'course', 'courses', 'learn', 'teach', 'class', 'classes', 'looking for', 'show me', 'want to', 'recommend', 'suggest', 'any'],
  greeting: ['hi', 'hello', 'hey', 'good morning', 'good afternoon', 'good evening', 'how far', 'howdy'],
  thanks: ['thanks', 'thank you', 'thank u', 'great', 'nice one', 'ok thanks'],
  thisCourse: ['this course', 'this one', 'that course', 'that one', 'it'],
  free: ['free', 'no cost', 'without paying', 'zero naira', 'no fee'],
  paid: ['paid', 'premium'],
  certificate: ['certificate', 'certificates', 'certified', 'cert'],
  short: ['short', 'quick', 'fast'],
  levels: {
    beginner: ['beginner', 'beginners', 'starter', 'basic', 'basics', 'easy', 'new to', 'no experience', 'intro', 'introduction', 'from scratch'],
    intermediate: ['intermediate', 'some experience'],
    advanced: ['advanced', 'expert', 'deep dive'],
  },
  categories: {
    'tech-data': ['data', 'tech', 'technology', 'coding', 'code', 'programming', 'python', 'excel', 'sql', 'computer', 'analytics', 'cyber', 'spreadsheet'],
    design: ['design', 'designer', 'ui', 'ux', 'canva', 'graphics', 'figma', 'flyer'],
    business: ['business', 'marketing', 'startup', 'entrepreneur', 'sell', 'selling', 'sales', 'sme', 'social media'],
    communication: ['writing', 'speaking', 'communication', 'public speaking', 'email', 'emails', 'presentation'],
    career: ['cv', 'resume', 'job', 'jobs', 'interview', 'career', 'employment'],
    finance: ['money', 'finance', 'budget', 'budgeting', 'saving', 'savings', 'invest', 'investing', 'investment'],
    engineering: ['engineering', 'arduino', 'electronics', 'circuit', 'circuits', 'robotics', 'hardware', 'microcontroller', 'iot'],
  },
  durationUnder: /\b(?:under|less than|below|shorter than)\s+(\d+)\s*(?:weeks?|wks?)\b/,
  durationAtMost: /\b(?:(?:within|max|maximum|at most|not more than|up to)\s+(\d+)\s*(?:weeks?|wks?)|(\d+)\s*(?:weeks?|wks?)\s*(?:or less|max|or under))\b/,
  stopWords: ['a', 'an', 'the', 'for', 'to', 'of', 'in', 'on', 'and', 'with', 'my', 'me', 'i', 'is', 'are', 'what', 'which', 'can', 'do', 'does', 'please', 'some', 'that', 'this', 'it', 'be', 'am', 'there', 'week', 'weeks', 'under'],
};
