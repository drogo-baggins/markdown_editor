//! Markdown processing built on top of [comrak](https://crates.io/crates/comrak).
//!
//! The frontend WYSIWYG editor is the source of truth for editing, but the
//! Rust backend still needs to render Markdown to HTML for the live preview,
//! the HTML export and the print-to-PDF path. All of these share a single
//! comrak options profile so the rendered output stays consistent.

use comrak::{
    markdown_to_html,
    options::{Extension, ListStyleType, Options, Parse, Render},
};

/// Build the comrak options used across the whole application.
///
/// We enable the full GFM extension set (tables, task lists, strikethrough,
/// autolinks) plus a few extra niceties that editors are expected to support:
/// footnotes, header ids, superscript and math. Syntax highlighting is handled
/// by the frontend (highlight.js/lowlight), so comrak just emits plain
/// `<pre><code class="language-xxx">` blocks.
fn default_options() -> Options<'static> {
    Options {
        extension: Extension {
            strikethrough: true,
            table: true,
            autolink: true,
            tasklist: true,
            superscript: true,
            footnotes: true,
            inline_footnotes: true,
            header_id_prefix: Some(String::new()),
            math_dollars: true,
            ..Default::default()
        },
        parse: Parse {
            smart: true,
            relaxed_tasklist_matching: true,
            ..Default::default()
        },
        render: Render {
            github_pre_lang: true,
            r#unsafe: true,
            prefer_fenced: true,
            tasklist_classes: true,
            list_style: ListStyleType::Dash,
            ..Default::default()
        },
    }
}

/// Render a Markdown string into HTML using the shared options profile.
#[tauri::command]
pub fn render_markdown(markdown: String) -> String {
    markdown_to_html(&markdown, &default_options())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_basic_markdown() {
        let html = markdown_to_html("# Hello", &default_options());
        assert!(html.contains("<h1"));
        assert!(html.contains("Hello"));
    }

    #[test]
    fn renders_gfm_table() {
        let md = "| a | b |\n| - | - |\n| 1 | 2 |\n";
        let html = markdown_to_html(md, &default_options());
        assert!(html.contains("<table>"));
    }

    #[test]
    fn renders_task_list() {
        let md = "- [x] done\n- [ ] todo\n";
        let html = markdown_to_html(md, &default_options());
        // comrak emits GFM-style checkboxes; the checked item carries `checked`.
        assert!(html.contains("checkbox") && html.contains("checked"));
    }

    #[test]
    fn renders_footnote() {
        let md = "Text[^1]\n\n[^1]: note\n";
        let html = markdown_to_html(md, &default_options());
        assert!(html.contains("footnote"));
    }
}
