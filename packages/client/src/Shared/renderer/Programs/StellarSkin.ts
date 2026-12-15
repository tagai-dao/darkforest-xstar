import { isLocatable } from "@df/gamelogic";
import { Biome, type Planet } from "@df/types";

export function stellarBiome(planet: Planet) {
  return isLocatable(planet) ? (planet.biome ?? Biome.UNKNOWN) : Biome.UNKNOWN;
}

// The two pigments describe a surface and its illuminated edges. The pattern
// is evaluated in object space so veins move with the rock, plasma or housing.
export const stellarSkin = `
  struct Skin { vec3 base; vec3 edge; float vein; };
  Skin skinAt(float biome, vec2 uv) {
    float x=uv.x, y=uv.y;
    if(biome == ${Biome.OCEAN}.) {
      float wave=sin(y*24.+2.*sin(9.*x+y*3.));
      return Skin(vec3(.035,.28,.91), vec3(.16,.98,1.), smoothstep(.55,1.,wave));
    }
    if(biome == ${Biome.FOREST}.) {
      float leaf=abs(fract(y*3.+abs(fract(x*2.)-.5)*1.4)-.5);
      return Skin(vec3(.02,.46,.24), vec3(.32,1.,.54),1.-smoothstep(.01,.11,leaf));
    }
    if(biome == ${Biome.GRASSLAND}.) {
      return Skin(vec3(.49,.72,.12), vec3(1.,.96,.42),smoothstep(.6,.99,sin(31.*x+5.*sin(4.*y))));
    }
    if(biome == ${Biome.TUNDRA}.) {
      float band=sin(18.*y+3.*sin(4.*x)+sin(9.*y));
      return Skin(vec3(.64,.18,.46), vec3(1.,.76,.91),smoothstep(.1,.92,band));
    }
    if(biome == ${Biome.SWAMP}.) {
      float pool=length(fract(uv*3.+.18*sin(uv.yx*7.))-.5);
      return Skin(vec3(.37,.085,.6),vec3(.87,.94,.22),1.-smoothstep(.025,.09,abs(pool-.25)));
    }
    if(biome == ${Biome.DESERT}.) {
      return Skin(vec3(.84,.38,.055), vec3(1.,.83,.34),smoothstep(.38,.93,fract(3.*y+.43*sin(6.*x))));
    }
    if(biome == ${Biome.ICE}.) {
      vec2 facet=abs(fract(vec2(x+y*.58,x-y*.58)*2.5)-.5);
      return Skin(vec3(.29,.71,.93),vec3(.9,1.,1.),1.-smoothstep(.0,.061,min(facet.x,facet.y)));
    }
    if(biome == ${Biome.WASTELAND}.) {
      return Skin(vec3(.29,.32,.38),vec3(1.,.32,.18),step(.8,fract(4.*x-y))*step(.34,fract(3.*y)));
    }
    if(biome == ${Biome.LAVA}.) {
      float fissure=abs(sin(x*9.+2.*sin(y*8.+sin(14.*x)))+.48*sin(y*11.));
      return Skin(vec3(.71,.045,.012),vec3(1.,.57,.055),1.-smoothstep(.035,.23,fissure));
    }
    if(biome == ${Biome.CORRUPTED}.) {
      float fault=fract(x*3.+floor(y*12.)*.37);
      return Skin(vec3(.24,.045,.48),vec3(.53,1.,.06),step(.63,fault));
    }
    return Skin(vec3(.29,.42,.65),vec3(.68,.9,1.),0.);
  }
`;
