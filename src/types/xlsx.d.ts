declare module 'xlsx' {
  export const utils: any;
  export function read(data: any, opts?: any): any;
  export function write(wb: any, opts?: any): any;
}
