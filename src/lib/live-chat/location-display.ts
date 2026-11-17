export type LocationSelection={latitude:number;longitude:number;name?:string;address?:string};

function coordinate(value:unknown,min:number,max:number){
 if(typeof value!=='number'&&typeof value!=='string')return null;
 if(typeof value==='string'&&!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))return null;
 const number=Number(value);
 return Number.isFinite(number)&&number>=min&&number<=max?number:null;
}

/** Provider and manually entered coordinates are validated before rendering any map. */
export function locationSelection(value:Record<string,unknown>):LocationSelection|null{
 const latitude=coordinate(value.latitude,-90,90),longitude=coordinate(value.longitude,-180,180);
 if(latitude===null||longitude===null)return null;
 const name=typeof value.name==='string'?value.name.trim().slice(0,120):'';
 const address=typeof value.address==='string'?value.address.trim().slice(0,240):'';
 return {latitude,longitude,...(name?{name}:{}),...(address?{address}:{})};
}

export function locationMapLink(point:LocationSelection){
 return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${point.latitude},${point.longitude}`)}`;
}

export function locationCoordinates(point:LocationSelection){
 return `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`;
}
