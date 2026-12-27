import { communityColor } from './communityColor'

export function CommunityDot({ community }) {
  const color = communityColor(community)
  if (!color) return null
  return <span className="community-dot" aria-hidden="true" style={{ '--community-color': color }}/>
}
