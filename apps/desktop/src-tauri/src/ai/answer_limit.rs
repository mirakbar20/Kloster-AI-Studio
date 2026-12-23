use super::types::ProviderId;

/// Enough for a long answer or a whole file together with the reasoning before it, which providers
/// count against the same limit.
pub(crate) const DEFAULT_ANSWER_TOKENS: u32 = 32_000;

/// Every chat model of the supported providers accepts a limit this small.
const ACCEPTED_BY_ANY_MODEL: u32 = 4_096;

/// The answer limit to send. A limit above what a model can write is refused by the provider, so
/// when the model's own maximum is unknown a large limit is left out and the provider applies its
/// own. Anthropic requires the field, and all its current models can write the default.
pub(crate) fn answer_limit(
    provider: ProviderId,
    requested: Option<u32>,
    model_maximum: Option<u64>,
) -> Option<u32> {
    let requested = requested.unwrap_or(DEFAULT_ANSWER_TOKENS);

    match model_maximum.filter(|maximum| *maximum > 0) {
        Some(maximum) => Some(requested.min(u32::try_from(maximum).unwrap_or(u32::MAX))),
        None if provider == ProviderId::Anthropic || requested <= ACCEPTED_BY_ANY_MODEL => {
            Some(requested)
        }
        None => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_asks_for_more_than_the_model_can_write() {
        assert_eq!(
            answer_limit(ProviderId::Google, None, Some(8_192)),
            Some(8_192)
        );
        assert_eq!(
            answer_limit(ProviderId::Google, None, Some(65_536)),
            Some(DEFAULT_ANSWER_TOKENS)
        );
        assert_eq!(
            answer_limit(ProviderId::Openai, Some(2_048), Some(128_000)),
            Some(2_048)
        );
    }

    #[test]
    fn leaves_a_large_limit_out_when_the_maximum_is_unknown() {
        assert_eq!(answer_limit(ProviderId::Openai, None, None), None);
        assert_eq!(
            answer_limit(ProviderId::OpenaiCompatible, Some(32_000), None),
            None
        );
        assert_eq!(
            answer_limit(ProviderId::OpenaiCompatible, Some(2_048), None),
            Some(2_048)
        );
        assert_eq!(
            answer_limit(ProviderId::Anthropic, None, Some(0)),
            Some(DEFAULT_ANSWER_TOKENS)
        );
    }
}
