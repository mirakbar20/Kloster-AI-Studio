//! Pictures that the person adds to a message. The kind of a picture comes from its bytes, never
//! from its name, and only kinds that the services of the app accept are let through.

use crate::db::Database;
use crate::error::{CommandError, CommandResult};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use rusqlite::{OptionalExtension, params};
use serde::{Deserialize, Serialize};

/// Services take about 5 MB for one picture, and Base64 makes it larger by a third.
pub const MAX_IMAGE_BYTES: usize = 3 * 1024 * 1024;
/// All pictures of one request together, in Base64. The smallest limit of a service is 20 MB.
const MAX_REQUEST_CHARS: usize = 16 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Image {
    pub media_type: String,
    /// The file in Base64.
    pub data: String,
}

fn media_type(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("image/png")
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("image/jpeg")
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        Some("image/webp")
    } else {
        None
    }
}

fn too_large() -> CommandError {
    CommandError::new("image_too_large", "A picture can have up to 3 MB.")
}

fn not_supported() -> CommandError {
    CommandError::new(
        "image_not_supported",
        "Only PNG, JPEG, and WebP pictures can be added.",
    )
}

impl Image {
    pub fn from_bytes(bytes: &[u8]) -> CommandResult<Self> {
        if bytes.len() > MAX_IMAGE_BYTES {
            return Err(too_large());
        }

        Ok(Self {
            media_type: media_type(bytes).ok_or_else(not_supported)?.to_string(),
            data: STANDARD.encode(bytes),
        })
    }

    pub fn validate(&self) -> CommandResult<()> {
        if self.data.len() > MAX_IMAGE_BYTES.div_ceil(3) * 4 {
            return Err(too_large());
        }

        let bytes = STANDARD.decode(&self.data).map_err(|_| not_supported())?;
        if media_type(&bytes) == Some(self.media_type.as_str()) {
            Ok(())
        } else {
            Err(not_supported())
        }
    }

    pub fn data_url(&self) -> String {
        format!("data:{};base64,{}", self.media_type, self.data)
    }
}

pub fn validate_all<'a>(images: impl Iterator<Item = &'a Image>) -> CommandResult<()> {
    let mut chars = 0usize;
    for image in images {
        image.validate()?;
        chars += image.data.len();
    }

    if chars > MAX_REQUEST_CHARS {
        return Err(CommandError::new(
            "image_too_large",
            "The pictures of one request are too large together.",
        ));
    }
    Ok(())
}

/// The pictures of the message that a task was started with.
pub fn for_run(database: &Database, run_id: &str) -> CommandResult<Vec<Image>> {
    let attachments: Option<Option<String>> = database.with_connection(|connection| {
        Ok(connection
            .query_row(
                "SELECT m.attachments FROM agent_runs r
                 JOIN messages m ON m.chat_id = r.chat_id
                 WHERE r.id = ?1 AND m.role = 'user' AND m.created_at <= r.created_at
                 ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1",
                params![run_id],
                |row| row.get(0),
            )
            .optional()?)
    })?;

    Ok(attachments
        .flatten()
        .and_then(|raw| serde_json::from_str::<Vec<crate::messages::MessageAttachment>>(&raw).ok())
        .unwrap_or_default()
        .into_iter()
        .filter_map(|attachment| attachment.image)
        .collect())
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) fn png() -> Image {
        Image::from_bytes(b"\x89PNG\r\n\x1a\nrest").expect("png")
    }

    #[test]
    fn the_bytes_decide_what_a_picture_is() {
        assert_eq!(png().media_type, "image/png");
        assert_eq!(
            Image::from_bytes(b"RIFF1234WEBPVP8 ")
                .expect("webp")
                .media_type,
            "image/webp"
        );
        assert_eq!(
            Image::from_bytes(&[0xFF, 0xD8, 0xFF, 0xE0])
                .expect("jpeg")
                .media_type,
            "image/jpeg"
        );
        for other in [&b"<svg></svg>"[..], b"GIF89a", b"", b"RIFF1234WAVE"] {
            assert_eq!(
                Image::from_bytes(other).unwrap_err().code,
                "image_not_supported"
            );
        }
    }

    #[test]
    fn a_picture_with_a_false_name_or_a_large_one_is_refused() {
        assert!(png().validate().is_ok());

        let mut renamed = png();
        renamed.media_type = "image/jpeg".to_string();
        assert_eq!(renamed.validate().unwrap_err().code, "image_not_supported");

        let mut broken = png();
        broken.data.push('!');
        assert_eq!(broken.validate().unwrap_err().code, "image_not_supported");

        let mut large = b"\x89PNG\r\n\x1a\n".to_vec();
        large.resize(MAX_IMAGE_BYTES, 0);
        let largest = Image::from_bytes(&large).expect("just fits");
        assert!(largest.validate().is_ok());
        large.push(0);
        assert_eq!(
            Image::from_bytes(&large).unwrap_err().code,
            "image_too_large"
        );

        assert!(validate_all([&largest; 4].into_iter()).is_ok());
        assert_eq!(
            validate_all([&largest; 5].into_iter()).unwrap_err().code,
            "image_too_large"
        );
    }

    #[test]
    fn a_task_gets_the_pictures_of_the_message_that_started_it() {
        let database = Database::open_in_memory().expect("database");
        database
            .with_connection(|connection| {
                let project = crate::projects::create_project(connection, "Demo", "/tmp/demo")?;
                let chat = crate::chats::create_chat_shell(connection, &project.id, None)?;
                let file = |image: Option<Image>| {
                    serde_json::to_string(&[crate::messages::MessageAttachment {
                        name: "a.png".to_string(),
                        relative_path: "a.png".to_string(),
                        content: String::new(),
                        size: 12,
                        truncated: false,
                        image,
                    }])
                    .expect("json")
                };
                for (id, attachments, time) in [
                    ("old", file(None), 1),
                    ("start", file(Some(png())), 5),
                    ("later", file(None), 9),
                ] {
                    connection.execute(
                        "INSERT INTO messages (id, chat_id, role, content, status, attachments,
                                               created_at, updated_at)
                         VALUES (?1, ?2, 'user', 'Look', 'complete', ?3, ?4, ?4)",
                        params![id, chat.id, attachments, time],
                    )?;
                }
                for (id, time) in [("run-old", 2), ("run", 6)] {
                    connection.execute(
                        "INSERT INTO agent_runs (id, chat_id, goal, mode, status, created_at,
                                                 updated_at)
                         VALUES (?1, ?2, 'Look', 'edit', 'completed', ?3, ?3)",
                        params![id, chat.id, time],
                    )?;
                }
                Ok(())
            })
            .expect("rows");

        assert_eq!(for_run(&database, "run").expect("images"), vec![png()]);
        assert!(for_run(&database, "run-old").expect("images").is_empty());
        assert!(for_run(&database, "missing").expect("images").is_empty());
    }
}
