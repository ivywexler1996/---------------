export const SUPPORT_AGENT_ALIASES = [
  'Михаил',
  'Анна',
  'Дмитрий',
  'Елена',
  'Алексей',
  'Наталья',
  'Сергей',
  'Мария',
  'Андрей',
  'Ольга',
  'Павел',
  'Ирина',
  'Иван',
  'Татьяна',
  'Кирилл',
  'Виктория',
  'Роман',
  'Екатерина',
  'Денис',
  'Светлана'
] as const;

export const pickNextAgentAlias = (threadCount: number): string =>
  SUPPORT_AGENT_ALIASES[threadCount % SUPPORT_AGENT_ALIASES.length] ?? SUPPORT_AGENT_ALIASES[0];
