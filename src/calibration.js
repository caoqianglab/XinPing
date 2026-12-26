/* Convert isotropic coordinate units to micrometres before geometry. */
(function(root){
  'use strict';
  // Read the decimal significand and exponent separately. This prevents
  // pixel index × scale from first rounding both factors in binary.
  const decimal=/^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;
  function parts(value) {
    const text=String(value);
    // Keep arithmetic bounded on long pasted fields. Numeric inputs and
    // exceptionally long strings use the ordinary JS decimal representation.
    const match=decimal.exec(text.length>2048 ? String(Number(text)) : text);
    if (!match || (!match[2] && !match[3])) return null;
    const fraction=match[3]||'';
    return {sign:match[1]==='-'?'-':'', digits:BigInt(match[2]+fraction),
      exponent:Number(match[4]||0)-fraction.length};
  }
  function converter(factor) {
    if (!Number.isFinite(factor) || factor<=0)
      throw new Error('Enter a positive scale in µm per coordinate unit.');
    // The importer validates the coordinate grammar before conversion.
    if (factor===1) return value=>Number(value);
    const scale=parts(factor);
    return value=>{
      const point=parts(value);
      if (!point) return NaN;
      if (!point.digits) return point.sign ? -0 : 0;
      const exponent=point.exponent+scale.exponent;
      if (!Number.isFinite(exponent)) return Number(value)*factor;
      const product=point.digits*scale.digits;
      return Number(point.sign+String(product)+'e'+exponent);
    };
  }
  root.NWCalibration=Object.freeze({converter});
  if (typeof module==='object' && module.exports) module.exports=root.NWCalibration;
})(globalThis);
