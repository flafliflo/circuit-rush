export function personality(id:number,difficulty:number){
 const rank=(id*3%7)/6
 return {skill:.9+.035*difficulty+.03*rank,aggression:.4+.55*rank,
  errorChance:.16-.05*difficulty+.05*rank,power:.94+.06*rank}
}