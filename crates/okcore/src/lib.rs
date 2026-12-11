//! אהלי קדם – חיפוש בקבצים: the engine behind the desktop app.
pub mod api;
pub mod bookparse;
pub mod bookmap;
pub mod booktext;
pub mod corpus;
pub mod dups;
pub mod engine;
pub mod extract;
pub mod fonts;
pub mod fsx;
pub mod guard;
pub mod hebnum;
pub mod hebrew;
pub mod library;
pub mod ocr;
pub mod okpack;
pub mod otzdb;
pub mod otzlinks;
pub mod packget;
pub mod platform;
pub mod query;
pub mod rsearch;
pub mod schema;
pub mod snippet;
pub mod synopsis;

pub use engine::Engine;
