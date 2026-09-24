const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../src/components/InquiriesModule.tsx');
const lines = fs.readFileSync(filePath, 'utf8').split('\n');

const signatureBlock = `
                        {chunkIndex === printChunks.length - 1 && (
                            <div className="mt-10 flex justify-end gap-20 flex-wrap w-full pl-20 pb-10">
                                {(Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))).length > 0 
                                    ? Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))) 
                                    : [displayFullName]).map((creatorName, idx) => (
                                    <div key={idx} className="text-center font-bold text-xl" style={{ minWidth: '150px' }}>
                                        <p className="mb-6">{creatorName}</p>
                                        <p dir="ltr">{new Date().toLocaleDateString('ar-IQ')}</p>
                                    </div>
                                ))}
                            </div>
                        )}
`;

// we want to insert signatureBlock after line 597 (which is </table>)
// wait, line numbers might be off by 1. let's just find the exact string.

let content = fs.readFileSync(filePath, 'utf8');

const targetToReplace = `                        </table>
                    </div>
                ))}
            </div>
                <div className="mt-10 flex justify-end gap-20 flex-wrap w-full pl-20">
                    {(Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))).length > 0 
                        ? Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))) 
                        : [displayFullName]).map((creatorName, idx) => (
                        <div key={idx} className="text-center font-bold text-xl" style={{ minWidth: '150px' }}>
                            <p className="mb-6">{creatorName}</p>
                            <p dir="ltr">{new Date().toLocaleDateString('ar-IQ')}</p>
                        </div>
                    ))}
                </div>
            </div>`;

const replacement = `                        </table>
                        {chunkIndex === printChunks.length - 1 && (
                            <div className="mt-10 flex justify-end gap-20 flex-wrap w-full pl-20">
                                {(Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))).length > 0 
                                    ? Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))) 
                                    : [displayFullName]).map((creatorName, idx) => (
                                    <div key={idx} className="text-center font-bold text-xl" style={{ minWidth: '150px' }}>
                                        <p className="mb-6">{creatorName}</p>
                                        <p dir="ltr">{new Date().toLocaleDateString('ar-IQ')}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>`;

content = content.replace(targetToReplace, replacement);
fs.writeFileSync(filePath, content);
console.log('Fixed');
