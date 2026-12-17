//! Optional OCR for scanned PDFs, using the OCR engine built into Windows 10/11.
//! Hebrew needs the Hebrew language (with its OCR part) installed in Windows settings.

use anyhow::Result;

/// Whether this Windows has an OCR engine, and whether it reads Hebrew.
#[derive(serde::Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[cfg_attr(test, ts(rename = "OcrAvailable"))]
pub struct Available {
    pub engine: bool,
    pub hebrew: bool,
}

#[cfg(windows)]
pub fn available() -> Available {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Media::Ocr::OcrEngine;
    let he = Language::CreateLanguage(&HSTRING::from("he")).ok().and_then(|l| OcrEngine::IsLanguageSupported(&l).ok()).unwrap_or(false);
    Available { engine: true, hebrew: he }
}

#[cfg(not(windows))]
pub fn available() -> Available {
    Available { engine: false, hebrew: false }
}

#[cfg(windows)]
pub fn recognize_png(png: &[u8]) -> Result<String> {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Graphics::Imaging::BitmapDecoder;
    use windows::Media::Ocr::OcrEngine;
    use windows::Security::Cryptography::CryptographicBuffer;
    use windows::Storage::Streams::InMemoryRandomAccessStream;

    let stream = InMemoryRandomAccessStream::new()?;
    let buf = CryptographicBuffer::CreateFromByteArray(png)?;
    stream.WriteAsync(&buf)?.get()?;
    stream.Seek(0)?;
    let decoder = BitmapDecoder::CreateAsync(&stream)?.get()?;
    let bitmap = decoder.GetSoftwareBitmapAsync()?.get()?;
    let lang = Language::CreateLanguage(&HSTRING::from("he"))?;
    let engine = OcrEngine::TryCreateFromLanguage(&lang).map_err(|_| anyhow::anyhow!("רכיב זיהוי הטקסט בעברית לא מותקן ב־Windows"))?;
    let result = engine.RecognizeAsync(&bitmap)?.get()?;
    let mut out = String::new();
    for line in result.Lines()? {
        out.push_str(&line.Text()?.to_string_lossy());
        out.push('\n');
    }
    Ok(out)
}

#[cfg(not(windows))]
pub fn recognize_png(_png: &[u8]) -> Result<String> {
    anyhow::bail!("זיהוי טקסט (OCR) זמין רק ב־Windows")
}
