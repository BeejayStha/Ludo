export const emojis=['😂','😮','👏','🔥','😭','🤝'];
export const cooldown=1800;
export function reactionOk(emoji,now,last){
 return emojis.includes(emoji)&&(last==null||now-last>=cooldown);
}
