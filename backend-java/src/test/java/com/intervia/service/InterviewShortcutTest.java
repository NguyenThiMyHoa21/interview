package com.intervia.service;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class InterviewShortcutTest {
    @ParameterizedTest
    @ValueSource(strings = {
            "Em sẽ giải thích nguyên lý, ví dụ và lý do chọn phương án.",
            "Câu hỏi này gợi ý dùng bộ nhớ đệm.",
            "Có thể bỏ qua bản ghi trùng."
    })
    void keepsTechnicalAnswersThatContainShortcutWords(String answer) {
        assertThat(SessionService.detectQuickIntent(answer)).isNull();
    }

    @ParameterizedTest
    @CsvSource({
            "Cho em gợi ý với!, HINT",
            "Bỏ qua câu này, SKIP",
            "Bạn có thể nhắc lại câu hỏi được không?, REPEAT",
            "Giai thich cau hoi, CLARIFY"
    })
    void recognizesWholeMessageShortcuts(String message, String intent) {
        assertThat(SessionService.detectQuickIntent(message)).isEqualTo(intent);
    }
}
