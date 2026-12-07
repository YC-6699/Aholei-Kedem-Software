//! Index schema and the two Hebrew tokenizers registered in Tantivy.

use crate::hebrew;
use tantivy::schema::{Field, IndexRecordOption, Schema, TextFieldIndexing, TextOptions, FAST, INDEXED, STORED, STRING};
use tantivy::tokenizer::{Token, TokenStream, Tokenizer};

pub const TOK_EXACT: &str = "he_exact";
pub const TOK_PREFIX: &str = "he_prefix";

/// Exact normalised words (no niqqud, folded finals, unified quotes).
#[derive(Clone, Default)]
pub struct HeExact;
/// The same words plus the forms without the prefix letters, at the same position.
#[derive(Clone, Default)]
pub struct HePrefix;

pub struct VecStream {
    toks: Vec<Token>,
    i: usize,
}
impl TokenStream for VecStream {
    fn advance(&mut self) -> bool {
        if self.i < self.toks.len() {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn token(&self) -> &Token {
        &self.toks[self.i - 1]
    }
    fn token_mut(&mut self) -> &mut Token {
        &mut self.toks[self.i - 1]
    }
}

fn build(text: &str, with_prefixes: bool) -> VecStream {
    let mut toks = Vec::new();
    let mut pos = 0usize;
    hebrew::tokenize_into(text, &mut |t| {
        if t.text.chars().count() > 60 {
            return; // junk such as base64 blobs
        }
        if with_prefixes {
            for v in hebrew::prefix_variants(&t.text) {
                toks.push(Token { offset_from: t.from, offset_to: t.to, position: pos, text: v, position_length: 1 });
            }
        } else {
            toks.push(Token { offset_from: t.from, offset_to: t.to, position: pos, text: t.text, position_length: 1 });
        }
        pos += 1;
    });
    VecStream { toks, i: 0 }
}

impl Tokenizer for HeExact {
    type TokenStream<'a> = VecStream;
    fn token_stream<'a>(&'a mut self, text: &'a str) -> VecStream {
        build(text, false)
    }
}
impl Tokenizer for HePrefix {
    type TokenStream<'a> = VecStream;
    fn token_stream<'a>(&'a mut self, text: &'a str) -> VecStream {
        build(text, true)
    }
}

#[derive(Clone, Copy)]
pub struct Fields {
    pub path: Field,
    pub root: Field,
    pub name: Field,
    pub name_pfx: Field,
    pub dir: Field,
    pub ext: Field,
    pub mtime: Field,
    pub size: Field,
    pub status: Field,
    pub body: Field,
    pub body_pfx: Field,
}

pub fn schema() -> (Schema, Fields) {
    let mut b = Schema::builder();
    let text = |tok: &str, stored: bool| {
        let o = TextOptions::default().set_indexing_options(TextFieldIndexing::default().set_tokenizer(tok).set_index_option(IndexRecordOption::WithFreqsAndPositions));
        if stored {
            o.set_stored()
        } else {
            o
        }
    };
    let f = Fields {
        path: b.add_text_field("path", STRING | STORED),
        root: b.add_text_field("root", STRING | STORED),
        name: b.add_text_field("name", text(TOK_EXACT, true)),
        name_pfx: b.add_text_field("name_pfx", text(TOK_PREFIX, false)),
        dir: b.add_text_field("dir", STORED),
        ext: b.add_text_field("ext", STRING | STORED),
        mtime: b.add_i64_field("mtime", INDEXED | STORED | FAST),
        size: b.add_u64_field("size", STORED),
        status: b.add_text_field("status", STRING | STORED),
        body: b.add_text_field("body", text(TOK_EXACT, true)),
        body_pfx: b.add_text_field("body_pfx", text(TOK_PREFIX, false)),
    };
    (b.build(), f)
}

pub fn register(index: &tantivy::Index) {
    index.tokenizers().register(TOK_EXACT, HeExact);
    index.tokenizers().register(TOK_PREFIX, HePrefix);
}
