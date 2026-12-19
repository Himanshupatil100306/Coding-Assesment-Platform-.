package com.codeszone.dto;

import com.codeszone.entity.OrganizationType;
import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;

/** Multipart text fields. The account email is taken from the logged-in user, never from the request. */
@Getter
@Setter
public class OrganizerApplicationForm {

    @NotBlank(message = "Enter your full name") @Size(max = 100)
    private String fullName;

    @NotBlank(message = "Enter your mobile number")
    @Pattern(regexp = "^\\+?[0-9 \\-]{7,19}$", message = "Enter a valid mobile number")
    private String mobile;

    @NotBlank(message = "Enter your designation") @Size(max = 100)
    private String designation;

    @NotBlank(message = "Tell us about yourself") @Size(min = 20, max = 1000, message = "Profile must be 20 to 1000 characters")
    private String profile;

    @NotBlank(message = "Enter the organization name") @Size(max = 150)
    private String organizationName;

    @NotBlank(message = "Enter the industry") @Size(max = 100)
    private String industry;

    @NotNull(message = "Choose an organization type")
    private OrganizationType organizationType;

    @Size(max = 200)
    @Pattern(regexp = "^$|^https?://[^\\s]+\\.[^\\s]+$", message = "Website must start with http:// or https://")
    private String website;

    @NotBlank(message = "Enter the official email") @Email(message = "Enter a valid official email") @Size(max = 255)
    private String officialEmail;

    @NotBlank(message = "Enter the organization address") @Size(max = 500)
    private String address;

    @NotBlank(message = "Enter your role in the organization") @Size(max = 100)
    private String applicantRole;
}
