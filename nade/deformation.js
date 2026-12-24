// Compact support: touch influence is exactly zero beyond this neighborhood.
export function localInfluence(dx,dy,radius=125){const d=(dx*dx+dy*dy)/(radius*radius);return d>=1?0:(1-d)**3;}
// Keep the dog's silhouette fixed. Only the independent fur overlay moves.
export function dogDeformation(x,y,input,displacement,amount,time,reduced,width=1){return[x,256+(y-256)*width];}
