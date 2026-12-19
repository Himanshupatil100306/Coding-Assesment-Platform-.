package com.codeszone.entity;

import jakarta.persistence.*;
import lombok.*;

/** Optional profile details, one row per user, stored as a JSON object. */
@Entity
@Table(name = "user_profiles")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class UserProfile {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(columnDefinition = "TEXT")
    private String data;
}
