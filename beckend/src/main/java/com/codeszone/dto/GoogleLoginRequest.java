package com.codeszone.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** The ID token Google gives the browser after the user chooses an account. */
@Data
public class GoogleLoginRequest {
    @NotBlank
    @Size(max = 4096)
    private String credential;
}
