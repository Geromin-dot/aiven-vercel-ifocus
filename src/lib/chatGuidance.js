const SUPPORT_TITLES = {
  safety: 'Your safety comes first',
  health: 'Take care of your health',
  rest: 'Take time to rest',
  personal: 'Support for what you are going through',
};

export function chatGuidance(message, supportType) {
  if (message.role !== 'assistant') return null;
  if (typeof message.guidance?.title === 'string' && typeof message.guidance?.message === 'string') return message.guidance;
  const content = typeof message.content === 'string' ? message.content : '';
  if (Object.hasOwn(SUPPORT_TITLES, supportType)) return { title: SUPPORT_TITLES[supportType], message: content, contacts: [] };
  const heading = content.match(/^(Your safety comes first|Your immediate safety comes first|Take care of your health first|Rest and basic needs come first|Pause studying and get medical help|Take a break from studying|Health questions need professional advice|You deserve support and a pause)\n\n/);
  if (heading) return { title: heading[1], message: content.slice(heading[0].length), contacts: [] };
  // Compatibility for earlier saved replies without structured guidance metadata.
  // Require personal advice plus a safety/rest/referral cue, not a lesson about health.
  const personalAdvice = /\b(?:please (?:do not|don['’]t|stop|pause|reach out|contact|seek)|you should (?:stop|pause|seek|contact)|i (?:can['’]t|cannot) (?:diagnose|recommend medication|provide medical))\b/i.test(content);
  const supportCue = /\b(?:harmful substance|stop studying|pause studying|urgent (?:medical )?help|emergency services|crisis hotline|school counsel[lo]+r|guidance counsel[lo]+r|qualified (?:mental health|healthcare|health care|medical) professional|take a (?:real |proper )?break|medication|diagnos[ei])\b/i.test(content);
  return personalAdvice && supportCue ? { title: 'Support guidance', message: content, contacts: [] } : null;
}
