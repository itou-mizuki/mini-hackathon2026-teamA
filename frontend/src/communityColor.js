const initial = new Map([
  ['大学', '#D99A32'],
  ['POSSE', '#299B77'],
  ['サークル', '#9671CA'],
  ['合唱サークル', '#9671CA'],
])
const palette = ['#C76B62', '#258B96', '#BA6EA2', '#808B37', '#7068B9', '#A66C43']

export function communityColor(community) {
  if (!community) return null
  if (/^#[0-9a-f]{6}$/i.test(community.color || '')) return community.color
  const name = community.name?.normalize('NFKC').trim().toUpperCase() || ''
  if (initial.has(name)) return initial.get(name)
  const key = String(community.id ?? name)
  let hash = 0
  for (const character of key) hash = (Math.imul(hash, 31) + character.codePointAt(0)) >>> 0
  return palette[hash % palette.length]
}
