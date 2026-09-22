import re

with open('src/components/InquiriesModule.tsx', 'r', encoding='utf-8') as f:
    code = f.read()

correct_compress = """
const compressImageAsBase64 = (file: File, maxWidth = 1024, maxHeight = 1024, quality = 0.7): Promise<string> => {
    return new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => reject(new Error("انتهى وقت معالجة الصورة")), 8000);

        try {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target?.result as string;
                img.onload = () => {
                    try {
                        const canvas = document.createElement('canvas');
                        let width = img.width;
                        let height = img.height;
                        if (width > height) { if (width > maxWidth) { height *= maxWidth / width; width = maxWidth; } }
                        else { if (height > maxHeight) { width *= maxHeight / height; height = maxHeight; } }
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx?.drawImage(img, 0, 0, width, height);
                        const dataUrl = canvas.toDataURL('image/jpeg', quality);
                        clearTimeout(timeoutId);
                        if (dataUrl.length > 900000) {
                            reject(new Error("حجم الصورة كبير جداً. الرجاء اختيار صورة أصغر."));
                        } else {
                            resolve(dataUrl);
                        }
                    } catch (e) {
                        clearTimeout(timeoutId);
                        resolve(event.target?.result as string);
                    }
                };
                img.onerror = () => {
                    clearTimeout(timeoutId);
                    resolve(event.target?.result as string);
                };
            };
            reader.onerror = () => {
                clearTimeout(timeoutId);
                reject(new Error("فشل قراءة الملف"));
            };
        } catch (e) {
            clearTimeout(timeoutId);
            reject(new Error("خطأ غير متوقع في معالجة الصورة"));
        }
    });
};
"""

# Replace the broken function
code = re.sub(r'const compressImageAsBase64 = .*?};', correct_compress, code, flags=re.DOTALL)

with open('src/components/InquiriesModule.tsx', 'w', encoding='utf-8') as f:
    f.write(code)
