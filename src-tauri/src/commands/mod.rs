//! IPC command modules.
//!
//! Each submodule groups related commands. They are re-exported here so that
//! `lib.rs` can register them all in a single `generate_handler!` call.

pub mod file;
